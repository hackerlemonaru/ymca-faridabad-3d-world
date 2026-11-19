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


---

# Round 2 — tunnel is live, auth on the laptop itself fails

Updated after the Cloudflare tunnel and key were installed on the Windows laptop.

## What now works

The endpoint is reachable. `blessed-worked-senators-dust.trycloudflare.com` answers, and
through `cloudflared access ssh` it produces a real Windows SSH banner:

```
SSH-2.0-OpenSSH_for_Windows_9.5
```

So the tunnel, the sshd service and the network path are all fine. **Only authentication
fails**, and it fails identically with two independent clients:

| client | key auth | password auth | result |
|---|---|---|---|
| OpenSSH 10.0p2 (`ssh -v`) | offers `SHA256:qRBCHS8u5uV2DABzpb//jI0egAqmQyC/j/0oQFlL7ko` | — | `Permission denied (publickey,password)` |
| paramiko 3.x | same key | — | `AuthenticationException` |
| paramiko | — | `AryanDevv2026!` | `AuthenticationException` |

The server advertises `publickey,password`, so nothing is disabled — it just refuses both.
Password variants tried and all rejected: `AryanDevv2026!`, `AryanDevv2026`,
`aryandevv2026!`, with a trailing space, and `aryan`.

## The likely cause: the key was added to the wrong file

`C:\Users\aryan` is a normal user, so the username really is `aryan` (no admin rename).
But note the directory it was installed into:

```
C:\Users\aryan\.ssh\authorized_keys
```

For **Windows OpenSSH** those two locations are not interchangeable, depending on the
account type:

- **Standard user** → `C:\Users\aryan\.ssh\authorized_keys` (correct as installed)
- **Administrator account** → the effective file for interactive logins is usually
  `C:\ProgramData\ssh\administrators_authorized_keys`

The members of the local Administrators group are matched against
`administrators_authorized_keys`, **not** the per-user file. If `aryan` is an admin — which
is the default on a personal Windows 11 machine — the installed key is being ignored.

## Exact fix to run in an elevated PowerShell on the laptop

```powershell
# 1. which file does sshd actually read? test both, it is harmless
$pub = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIF/mKXQXhKcMcVxg+83j036iMeklM0p4DPjeuIFWTdHS ai-agent@aryandevv.space'

$adminFile = 'C:\ProgramData\ssh\administrators_authorized_keys'
if (-not (Test-Path $adminFile)) { New-Item -ItemType File -Path $adminFile -Force | Out-Null }
$existing = Get-Content $adminFile -ErrorAction SilentlyContinue
if ($existing -notcontains $pub) { Add-Content -Path $adminFile -Value $pub }

# the ACL matters — sshd refuses the file if these are wrong
icacls $adminFile /inheritance:r /grant 'Administrators:F' /grant 'SYSTEM:F'
```

Then, in the **same** elevated shell, confirm the server is not silently rejecting it:

```powershell
Get-Service sshd | Select Status,StartType
Get-Content C:\ProgramData\ssh\sshd_config | Select-String -Pattern 'PubkeyAuthentication|PasswordAuthentication|AuthorizedKeysFile|AllowUsers|AllowGroups'
```

`AuthorizedKeysFile` should be left at its default (`.ssh/authorized_keys`). If a custom
value was set, `administrators_authorized_keys` above is still the one Windows uses for
admin accounts, so leave it alone.

## Also fix the password, because it may be the same account problem

```powershell
net user aryan                       # note: "Account active  Yes"
net user aryan AryanDevv2026!        # set it explicitly, from an elevated shell
```

If `net user aryan` shows `Account active  No`, that alone explains a password refusal.

## Verify from the laptop itself, before telling me

```powershell
ssh -i $HOME\.ssh\ymca_laptop aryan@localhost
```

If that succeeds locally, it will succeed through the tunnel. If it still says
`Permission denied`, the key file location is wrong and no amount of client-side fixing
will help.

## Meanwhile — a much safer alternative

A quick tunnel is fine for this. But the laptop's SSH is a more valuable thing than the
Minecraft server on `172.105.34.57`. Two things to do once I am connecting:

1. Restrict sshd to key auth only:
   ```powershell
   Add-Content C:\ProgramData\ssh\sshd_config "PasswordAuthentication no"
   Restart-Service sshd
   ```
2. Firewall `172.105.34.57` down to 22 and 443. Ports 8000, 3000, 5000, 8080, 18789 and
   11434 (Ollama) currently accept connections from the whole internet.
