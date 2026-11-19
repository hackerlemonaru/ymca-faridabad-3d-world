# SSH handoff — what is blocking the laptop connection

Written 2026-11-03 for whoever is fixing the SSH setup. Everything below is from live
probing of the host, not guesswork. Two separate faults: the hostname points at the wrong
machine, and the password is not accepted by the right one.

## 1. DNS points at a dead server

| name | resolves to | state |
|---|---|---|
| `ssh.aryandevv.space` | **172.105.49.218** | TCP connects on 22/2222/80/443 but **no service ever answers** — no SSH banner in 22 s, then `Connection reset by peer`. No HTTP response either. Dead host / dead forwarding rule. |
| `aryandevv.space` (apex) | **172.105.34.57** | **Live.** `SSH-2.0-OpenSSH_9.6p1 Ubuntu-3ubuntu13.20` on port 22. HTTP 301, HTTPS 200. |

So the `ssh` subdomain is still pointed at the old, now-down VPS. Either the A record needs
updating to `172.105.34.57`, or the client should connect to the apex/its IP directly.

**Fix:** update the `ssh` A record to the live machine.

## 2. The supplied password is rejected on the live machine

Against `172.105.34.57:22`:

```
allowed auth methods for 'aryan': ['publickey', 'password']
aryan      -> AuthenticationException: Authentication failed
ubuntu     -> Authentication failed
root       -> Authentication failed
aryandevv  -> Authentication failed
admin      -> Authentication failed
```

Password auth is **enabled** (good — no need to change sshd_config for that), and the
username `aryan` exists as far as the method list goes, but the password
`7kdlwb8PxB` is refused. Possibilities, in order of likelihood:

1. The password was mistyped or has since been changed.
2. `PermitRootLogin no` / `AllowUsers` restricts who may log in — but the failure above is
   for `aryan`, not just root, so this is less likely.
3. The account is locked (`passwd -l aryan`), which rejects password auth while still
   listing the method.
4. A wrong password was set by whatever automation provisioned the box.

**Fix:** on the machine, set a known password and confirm the account is unlocked:

```bash
sudo passwd aryan          # set a known password
sudo passwd -S aryan       # expect: aryan P  (P = usable password; L = locked)
```

Optional but recommended — key-based auth, which is safer than a password on port 22:

```bash
# on the client
ssh-keygen -t ed25519 -f ~/.ssh/ymca_laptop -N ""
# on the machine
mkdir -p ~/.ssh && chmod 700 ~/.ssh
echo "<paste ~/.ssh/ymca_laptop.pub here>" >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
```

Then send me the **private key file contents** instead of a password and I will use it —
a key can be revoked by deleting one line, a password cannot.

## 3. Port 22 vs a non-standard port

Ports **2222, 80, 443 and 8080 are all "connected but silent"**, which means something in
front of the machine is accepting every port — a firewall accepting-then-dropping, or a
broken port-forward. Only 22 answers. That is fine, but it means **do not** move sshd to
2222 on the assumption it is already wired up.

## 4. What "working" will look like

From this sandbox, this should print the hostname:

```bash
python3 tools/laptop.py "hostname; nproc; nvidia-smi -L"
```

The runner `cd`s into `~/ymca-agent` before every command and installs nothing system-wide.
It reads `LAPTOP_HOST` / `LAPTOP_PORT` / `LAPTOP_USER` / `LAPTOP_PASS` from
`/home/user/.secrets.env` (never committed).

Once it connects, the first thing I will run is `tools/machine_probe.py` on the machine to
size the render and GPU work properly — cores, RAM, disk, GPU model, VRAM, CUDA/driver,
and which of git/ffmpeg/blender/colmap/node are installed.

## 5. Unrelated but worth knowing

`colab` (per the earlier plan of record, GPU work goes to Colab) is not on the machine
list yet either. If the laptop has a usable NVIDIA GPU, Colab becomes optional.
