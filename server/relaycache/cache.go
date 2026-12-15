// Package relaycache keeps the answers a relay fetched from another site, in memory and in one
// file per answer on disk, so that only the first reader to ask for an address waits for that
// site, also after a restart. Like nginx's proxy_cache: the least recently used answers are
// removed first once memory or disk hold more than their bound, and an answer older than its time
// to live is fetched again. Used by the DoP relay (server/dop), the BJT scans
// (server/editionscans) and the DPD relay (server/dpd).
package relaycache

import (
	"container/list"
	"context"
	"crypto/sha256"
	"encoding/gob"
	"encoding/hex"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"
)

// once the disk holds more than its bound, answers are removed down to diskLowWater of it, so
// that removing is rare
const diskLowWater = 0.9

// Answer: what the other site answered, as the relay sends it on
type Answer struct {
	Status int
	Header map[string]string
	Body   []byte
}

// Cache: answers by key (an address), the least recently used dropped from memory first once they
// take more than max bytes; an answer older than ttl is fetched again
type Cache struct {
	mu       sync.Mutex
	max, sum int
	ttl      time.Duration
	order    *list.List // of *cacheEntry, the most recently used first
	byKey    map[string]*list.Element
	pending  map[string]*pendingFetch
	dir      string // where the answers are kept on disk; empty: only in memory
	disk     *diskIndex
}

type cacheEntry struct {
	key string
	a   *Answer
	at  time.Time
}

// pendingFetch: a fetch under way, which those asking for the same address wait for. waiters
// counts the contexts still waiting for it; when the last leaves, the upstream fetch is cancelled
// after grace (or at once when grace is zero), unless a new waiter arrives before.
type pendingFetch struct {
	done     chan struct{}
	a        *Answer
	cookies  []string
	err      error
	waiters  int
	cancel   context.CancelFunc
	timer    *time.Timer
	finished bool
	canceled bool
}

// New: a cache of at most max bytes in memory, keeping answers for ttl, only in memory until
// UseDir gives it a directory
func New(max int, ttl time.Duration) *Cache {
	return &Cache{max: max, ttl: ttl, order: list.New(), byKey: map[string]*list.Element{},
		pending: map[string]*pendingFetch{}, disk: newDiskIndex(0)}
}

// UseDir keeps the answers in dir from now on, in at most maxBytes; it drops the expired ones
// kept there and the temporary files of writes cut short, and the least recently used ones beyond
// maxBytes. A file's last use before the restart is not known: its write stands for it.
func (c *Cache) UseDir(dir string, maxBytes int64) error {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	c.mu.Lock()
	c.dir = dir
	c.disk = newDiskIndex(maxBytes)
	c.mu.Unlock()
	files, _ := filepath.Glob(filepath.Join(dir, "*.gob"))
	for _, f := range files {
		info, err := os.Stat(f)
		if err != nil {
			continue
		}
		if time.Since(info.ModTime()) > c.ttl {
			os.Remove(f)
		} else {
			c.disk.add(f, info.Size(), info.ModTime())
		}
	}
	c.disk.trim()
	tmps, _ := filepath.Glob(filepath.Join(dir, ".tmp-*"))
	for _, f := range tmps {
		os.Remove(f)
	}
	return nil
}

// Get: the answer kept for key, or nil
func (c *Cache) Get(key string) *Answer {
	c.mu.Lock()
	if el, ok := c.byKey[key]; ok {
		e := el.Value.(*cacheEntry)
		if time.Since(e.at) <= c.ttl {
			c.order.MoveToFront(el)
			dir := c.dir
			c.mu.Unlock()
			c.disk.touch(fileOf(dir, key))
			return e.a
		}
		c.remove(el)
	}
	dir := c.dir
	c.mu.Unlock()
	// not in memory: on disk, then kept in memory too
	a, at := readFile(dir, key)
	if a == nil {
		return nil
	}
	if time.Since(at) > c.ttl {
		c.disk.remove(fileOf(dir, key))
		return nil
	}
	c.disk.touch(fileOf(dir, key))
	c.mu.Lock()
	c.keep(key, a, at)
	c.mu.Unlock()
	return a
}

// Fetch runs get once for every key asked for at the same time and keeps its answer when it is
// a 200; the values get returns besides it (the cookies of the DoP) go only to the first who asked
func (c *Cache) Fetch(key string, get func() (*Answer, []string, error)) (*Answer, []string, error) {
	return c.FetchContext(context.Background(), key, 0, func(context.Context) (*Answer, []string, error) {
		return get()
	})
}

// FetchContext is Fetch with a context per caller and cancellation of the upstream fetch:
//   - every caller waiting for the same key shares one get, run in its own goroutine;
//   - when a caller's ctx ends, only that caller returns ctx.Err();
//   - when the last waiter leaves, the upstream context is cancelled at once if grace is zero,
//     or after grace if nobody comes back to the same request in the meantime;
//   - an answer that completes before cancellation is kept when it is a 200; an upstream error
//     or a cancellation is never kept.
//
// get receives the context that is cancelled when the last waiter leaves.
func (c *Cache) FetchContext(ctx context.Context, key string, grace time.Duration, get func(context.Context) (*Answer, []string, error)) (*Answer, []string, error) {
	if ctx == nil {
		ctx = context.Background()
	}
	if err := ctx.Err(); err != nil {
		return nil, nil, err
	}
	c.mu.Lock()
	p, ok := c.pending[key]
	creator := !ok
	if !ok {
		upstreamCtx, cancel := context.WithCancel(context.Background())
		p = &pendingFetch{done: make(chan struct{}), cancel: cancel, waiters: 1}
		c.pending[key] = p
		c.mu.Unlock()
		go c.runFetch(key, p, upstreamCtx, get)
	} else {
		p.waiters++
		if p.timer != nil {
			p.timer.Stop()
			p.timer = nil
		}
		c.mu.Unlock()
	}
	select {
	case <-p.done:
		var cookies []string
		if creator {
			cookies = p.cookies
		}
		return p.a, cookies, p.err
	case <-ctx.Done():
		c.leaveFetch(key, p, grace)
		return nil, nil, ctx.Err()
	}
}

// runFetch performs get outside the lock, keeps a 200 answer, and closes done for every waiter
func (c *Cache) runFetch(key string, p *pendingFetch, upstreamCtx context.Context, get func(context.Context) (*Answer, []string, error)) {
	a, cookies, err := get(upstreamCtx)
	c.mu.Lock()
	if p.canceled {
		p.finished = true
		c.mu.Unlock()
		p.cancel()
		close(p.done)
		return
	}
	p.finished = true
	if p.timer != nil {
		p.timer.Stop()
		p.timer = nil
	}
	p.cancel()
	if c.pending[key] == p {
		delete(c.pending, key)
	}
	if err == nil && a != nil && a.Status == 200 {
		c.keep(key, a, time.Now())
	}
	dir := c.dir
	c.mu.Unlock()
	if err == nil && a != nil && a.Status == 200 {
		if file, size := writeFile(dir, key, a); file != "" {
			c.disk.add(file, size, time.Now())
			c.disk.trim()
		}
	}
	p.a, p.cookies, p.err = a, cookies, err
	close(p.done)
}

// leaveFetch removes one waiter; when it was the last, schedules the cancellation of the
// upstream fetch after grace or cancels it now
func (c *Cache) leaveFetch(key string, p *pendingFetch, grace time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if p.finished || p.canceled {
		return
	}
	if p.waiters > 0 {
		p.waiters--
	}
	if p.waiters > 0 || p.timer != nil {
		return
	}
	if grace <= 0 {
		c.cancelFetchLocked(key, p)
		return
	}
	p.timer = time.AfterFunc(grace, func() {
		c.mu.Lock()
		defer c.mu.Unlock()
		if p.finished || p.canceled || p.waiters > 0 {
			return
		}
		p.timer = nil
		c.cancelFetchLocked(key, p)
	})
}

// cancelFetchLocked cancels the upstream context and removes the pending fetch so the next
// caller starts a new one; the caller holds mu
func (c *Cache) cancelFetchLocked(key string, p *pendingFetch) {
	if p.finished || p.canceled {
		return
	}
	p.canceled = true
	if p.timer != nil {
		p.timer.Stop()
		p.timer = nil
	}
	if c.pending[key] == p {
		delete(c.pending, key)
	}
	p.cancel()
}

// keep holds a in memory, fetched at at; the caller holds mu
func (c *Cache) keep(key string, a *Answer, at time.Time) {
	if el, ok := c.byKey[key]; ok {
		c.remove(el)
	}
	if len(a.Body) > c.max {
		return
	}
	c.byKey[key] = c.order.PushFront(&cacheEntry{key: key, a: a, at: at})
	c.sum += len(a.Body)
	for c.sum > c.max {
		c.remove(c.order.Back())
	}
}

// remove drops an entry; the caller holds mu
func (c *Cache) remove(el *list.Element) {
	e := el.Value.(*cacheEntry)
	c.order.Remove(el)
	delete(c.byKey, e.key)
	c.sum -= len(e.a.Body)
}

// stored: an answer as kept on disk
type stored struct {
	Key    string
	At     time.Time
	Status int
	Header map[string]string
	Body   []byte
}

// fileOf: the file of a key, named by its hash (the keys are addresses with any characters)
func fileOf(dir, key string) string {
	sum := sha256.Sum256([]byte(key))
	return filepath.Join(dir, hex.EncodeToString(sum[:])+".gob")
}

// readFile: the answer kept on disk for key and when it was fetched, or nil
func readFile(dir, key string) (*Answer, time.Time) {
	if dir == "" {
		return nil, time.Time{}
	}
	f, err := os.Open(fileOf(dir, key))
	if err != nil {
		return nil, time.Time{}
	}
	defer f.Close()
	var s stored
	if gob.NewDecoder(f).Decode(&s) != nil || s.Key != key {
		return nil, time.Time{}
	}
	return &Answer{Status: s.Status, Header: s.Header, Body: s.Body}, s.At
}

// writeFile keeps a on disk, written whole or not at all: its file and size ("" when not written)
func writeFile(dir, key string, a *Answer) (string, int64) {
	if dir == "" {
		return "", 0
	}
	file := fileOf(dir, key)
	tmp, err := os.CreateTemp(dir, ".tmp-*")
	if err != nil {
		return "", 0
	}
	err = gob.NewEncoder(tmp).Encode(stored{Key: key, At: time.Now(), Status: a.Status, Header: a.Header, Body: a.Body})
	if cerr := tmp.Close(); err == nil {
		err = cerr
	}
	var info os.FileInfo
	if err == nil {
		info, err = os.Stat(tmp.Name())
	}
	if err == nil {
		err = os.Rename(tmp.Name(), file)
	}
	if err != nil {
		os.Remove(tmp.Name())
		return "", 0
	}
	return file, info.Size()
}

// diskIndex: the files of the cache, their sizes and last use, to keep them within max bytes
type diskIndex struct {
	mu       sync.Mutex
	max, sum int64
	files    map[string]*diskFile
}

type diskFile struct {
	size int64
	used time.Time
}

func newDiskIndex(max int64) *diskIndex {
	return &diskIndex{max: max, files: map[string]*diskFile{}}
}

func (d *diskIndex) add(file string, size int64, used time.Time) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if f, ok := d.files[file]; ok {
		d.sum -= f.size
	}
	d.files[file] = &diskFile{size: size, used: used}
	d.sum += size
}

func (d *diskIndex) touch(file string) {
	d.mu.Lock()
	defer d.mu.Unlock()
	if f, ok := d.files[file]; ok {
		f.used = time.Now()
	}
}

func (d *diskIndex) remove(file string) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.drop(file)
}

// drop removes a file; the caller holds mu
func (d *diskIndex) drop(file string) {
	if f, ok := d.files[file]; ok {
		d.sum -= f.size
		delete(d.files, file)
	}
	os.Remove(file)
}

// trim removes the least recently used files once they take more than max, down to diskLowWater
// of it
func (d *diskIndex) trim() {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.sum <= d.max {
		return
	}
	names := make([]string, 0, len(d.files))
	for name := range d.files {
		names = append(names, name)
	}
	sort.Slice(names, func(i, j int) bool { return d.files[names[i]].used.Before(d.files[names[j]].used) })
	low := int64(float64(d.max) * diskLowWater)
	for _, name := range names {
		if d.sum <= low {
			break
		}
		d.drop(name)
	}
}
