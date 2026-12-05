# Cockpit administration on the VPS

The production panel is at `https://www.collated-tipitaka.net/admin/`. The
`www` name has its own browser origin, resolves to the VPS and is covered by
the existing certificate. Ordinary `www` requests still redirect to the main
site. The reader and its dictionary origins are unchanged.

Nginx checks an Authelia session before forwarding any `/admin/` request or
WebSocket to Cockpit. The gateway runs on `127.0.0.1:19091`; Cockpit's systemd
socket listens only on `127.0.0.1:9090` and `[::1]:9090`. The public firewalld
zone does not permit the `cockpit` service. Nginx verifies Cockpit's local TLS
certificate against `/etc/cockpit/ws-certs.d/0-self-signed-ca.pem`.

The first login is a separate Authelia account with two factors: its password
and a one-time code (TOTP, six digits every 30 seconds) from an authenticator
app; `/admin/` has the policy `two_factor` (since 2026-12-04). The second login
is the dedicated Linux account `tipitaka-admin`, which can use sudo. SSH password
and keyboard-interactive authentication remain disabled. The initial credentials were saved on the
administrator's workstation at `~/.local/share/tipitaka-admin/credenciales.txt`
with mode `0600`; they are not part of this repository.

The files here describe the deployed pieces. `nginx-www.conf` is the virtual
server currently appended to `/etc/nginx/conf.d/tipitaka.conf`, not a second
file to add alongside the same server. The existing default HTTPS server must
use `server_name _;` without also claiming the `www` name. `cockpit.conf` is
installed in `/etc/cockpit/`; `cockpit.socket.conf` is installed as
`/etc/systemd/system/cockpit.socket.d/listen.conf`. `tipitaka-cockpit-auth-notifications.service` and
`.timer` are installed in `/etc/systemd/system/` (the timer enabled). Test nginx with `nginx -t`
before reloading it.

Production loads [`tipitaka-hardening.conf`](../nginx/tipitaka-hardening.conf)
from `/etc/nginx/conf.d/`. It returns 429 above the per-IP limits for full-text
search, the DPD HTML relay, and the Authelia password form. Each limit permits
a burst without delaying normal requests. Cockpit keeps its own WebSocket
read timeout.

Authelia 4.39.28 is installed at
`/usr/local/libexec/tipitaka-cockpit-auth/authelia`, with the service unit in
`/etc/systemd/system/`. It is a verified upstream binary, not an RPM, and does
not receive distribution package updates. Check for security releases and
verify the upstream signature before updating it. The root-only configuration
and password hash are in `/etc/tipitaka/cockpit-auth/`; systemd supplies private
copies to the service with `LoadCredential`. `authelia.example.json` contains
placeholders only. The service overrides its file-backend path with the
credential path. Preserve the configuration secrets and the SQLite state in
`/var/lib/tipitaka-cockpit-auth/` in protected backups.

The gateway has no email delivery configured. Password reset and password
change in its web interface are disabled. Its one-time codes (for instance the
identity check asked before registering a TOTP device at
`/acceso/settings`) are written to `/var/lib/tipitaka-cockpit-auth/notification.txt`
instead, together with the address that asked for them; read it as root over
SSH. `tipitaka-cockpit-auth-notifications.timer` empties it every 15 minutes
once a notification is older than that, so neither codes nor addresses are kept.

To register a new TOTP device (another phone, or after losing one), sign in at
`/acceso/settings`, open Two-Factor Authentication, add a One-Time Password and
give the code from the notification file. Authelia offers the registration
only while some rule asks for `two_factor`. Without the phone, and without the
secret saved when it was registered, delete the `admin` row of
`totp_configurations` in the gateway's SQLite database with the service
stopped (or set the rule back to `one_factor`), then register again. To rotate the gateway password, use
the installed `authelia crypto hash generate argon2` command, replace the
`admin` password hash in the root-only `users.yml`, and restart
`tipitaka-cockpit-auth.service` so systemd refreshes the credential. Change the
Linux account password separately with `passwd tipitaka-admin` over root SSH.

If the gateway or nginx is unavailable, keep port 9090 private and use an SSH
tunnel from the administrator's computer. SSH forwarding is off on the VPS
(`/etc/ssh/sshd_config.d/00-tipitaka-hardening.conf`, `AllowTcpForwarding no`),
so first set `AllowTcpForwarding local` there and `systemctl reload sshd`, and
set it back afterwards:

```sh
ssh -i ~/.ssh/tipitaka_vps -o ExitOnForwardFailure=yes -N \
  -L 127.0.0.1:19090:127.0.0.1:9090 root@13.140.253.216
```

Open `https://127.0.0.1:19090/admin/` and authenticate with the Linux account.
Cockpit's local certificate is self-signed; verify its fingerprint before
accepting a browser exception. Reload nginx after Cockpit's local CA certificate
changes so the proxy picks up the new trust anchor. The original nginx file
from this deployment is retained on the VPS in
`/root/tipitaka-cockpit-stage.CM1yPRRV/tipitaka.conf.backup`.
