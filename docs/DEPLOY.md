# Deploying to AWS (EC2)

One EC2 instance runs everything: Caddy (HTTPS), the Next.js frontend, the FastAPI backend and Docker for the sandbox. The database stays on Neon.

```
Internet ─► Caddy :443 (HTTPS + login) ─┬─► Next.js  127.0.0.1:3000   (everything except /api and /ws)
                                        └─► FastAPI  127.0.0.1:8001   (/api/* and /ws/*) ─► Docker ─► sandbox containers
```

Only Caddy is reachable from the internet. The app itself listens on localhost.

## Read this first: what is public and what is protected

The app lets whoever uses it run arbitrary Python on this server and spend your Gemini API keys. The in-app sign-in only lives in the browser and does not protect the API. So the deployment is split in two:

- **Public:** the landing page, the sign-up page and `/demo`, a replay of a real recorded session. None of these run code, so they are safe to put on a resume.
- **Protected:** the live workspace (`/app`), the API (`/api/*`) and the WebSocket (`/ws/*`) sit behind an HTTP login (Caddy basic auth). Share the password only with people you want running code, for example an interviewer.

`setup.sh` asks for the login. Leave the username blank to run the workspace without one.

Running **without** a password means anyone who finds the address can run code in a container on your server. The sandbox gets internet access whenever a run lists packages to install, so it could be abused (mining, scanning, spam), and AWS can suspend an account over abuse reports. The Gemini quota is the smaller risk. Only do this for a short-lived demo or with the understanding above.

To change the login on a running server, edit `/etc/caddy/Caddyfile` (the `basic_auth @live { user hash }` block, with a hash from `caddy hash-password`) and run `sudo systemctl reload caddy`.

## 1. Launch the instance

Use whichever region your account allows. On the Idea Incubator free plan an organisation-level policy (an SCP) only permits **Asia Pacific (Sydney) `ap-southeast-2`**, and calls to other regions such as `us-east-1` are denied. The Neon database lives in `us-east-1`, so each database call from Sydney is slower (roughly 200 ms round trip). That is fine for a demo. If it bothers you, create a Neon project in an AWS Sydney region and point `DATABASE_URL` at it.

EC2 → **Launch instance**:

| Setting | Value |
| --- | --- |
| Name | `sandbox-forge` |
| AMI | Ubuntu Server 24.04 LTS (64-bit x86) |
| Instance type | `t3.small` (2 GB RAM). Use whichever type the console marks as **Free plan eligible**. Avoid 1 GB types if you can |
| Key pair | Create one and keep the `.pem` file safe |
| Security group | Allow **SSH (22) from My IP**, **HTTP (80)** and **HTTPS (443)** from anywhere. Ports 80 and 443 must be open to the world so Let's Encrypt can issue the certificate |
| Storage | 20 GiB gp3 |

Open **Advanced details** and set:
- **Metadata version: V2 only (token required)**
- **Metadata response hop limit: 1**
- **IAM instance profile: none**

These stop code running inside a sandbox container from reaching the instance's AWS metadata service.

Then launch it. Completing "Launch an instance using EC2" may also earn the activity credit shown in your Free plan dashboard.

## 2. Give it a fixed IP

EC2 → **Elastic IPs** → Allocate → Associate it with the instance. Do this before setup. The site's address is built from this IP, and without an Elastic IP it changes every time you stop and start the instance.

## 3. Connect

From PowerShell, in the folder with your key:

```powershell
ssh -i .\your-key.pem ubuntu@<ELASTIC_IP>
```

If Windows complains the key is "too open", restrict it to your user:

```powershell
icacls .\your-key.pem /inheritance:r /grant:r "$($env:USERNAME):(R)"
```

## 4. Install

On the server:

```bash
sudo git clone https://github.com/Vaatsal-source/SandboxForge.git /opt/sandboxforge
sudo nano /opt/sandboxforge/backend/.env
```

Paste the same three values you use locally (see `backend/.env.example`): `ORCHESTRATOR_GEMINI_API_KEY`, `DEBUGGER_GEMINI_API_KEY`, `DATABASE_URL`. Save with Ctrl+O, Enter, Ctrl+X. Then:

```bash
sudo bash /opt/sandboxforge/deploy/setup.sh
```

It asks for an optional username and password for the site, installs everything, builds the frontend and starts the services. It takes several minutes. When it finishes it prints your address, which looks like `https://54-12-34-56.sslip.io`. To use your own domain instead, point an A record at the Elastic IP and run the script with `DOMAIN=app.example.com`.

## 5. Check it works

1. Open the printed address and click **Watch a demo run**. Then open the live workspace and log in. The first request can take a few seconds while the certificate is issued.
2. Create an account in the app and run a small task.
3. If a run does nothing, check the logs below.

## Doing it from the command line instead of the console

Everything above can be scripted with the AWS CLI. These are the commands used for the live deployment (Sydney, `t3.small`). Replace the IDs with your own. On Windows Git Bash, set `MSYS2_ARG_CONV_EXCL="*"` first, otherwise `/dev/sda1` and similar arguments get rewritten into Windows paths.

```bash
export AWS_PROFILE=<your-profile> AWS_REGION=ap-southeast-2

# 0. Who am I, and what is allowed? (read-only, safe)
aws sts get-caller-identity
aws freetier get-account-plan-state --region us-east-1      # credits and expiry

# 1. Find the official Ubuntu 24.04 image
aws ec2 describe-images --owners 099720109477 \
  --filters "Name=name,Values=ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*" \
  --query "sort_by(Images,&CreationDate)[-1].ImageId" --output text

# 2. Key pair (keeps the private key out of the terminal output)
aws ec2 create-key-pair --key-name sandbox-forge --key-type ed25519 --query KeyMaterial --output text > ~/.ssh/sandbox-forge.pem

# 3. Firewall: SSH from your IP only, web from anywhere
SG=$(aws ec2 create-security-group --group-name sandbox-forge-sg --description "Sandbox Forge" --vpc-id <default-vpc-id> --query GroupId --output text)
aws ec2 authorize-security-group-ingress --group-id $SG --ip-permissions \
  "IpProtocol=tcp,FromPort=22,ToPort=22,IpRanges=[{CidrIp=<your-ip>/32}]" \
  "IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0}]" \
  "IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0}]"

# 4. Launch. Run it once with --dry-run first: "DryRunOperation ... would have succeeded" means it will work.
aws ec2 run-instances --image-id <ami-id> --instance-type t3.small --key-name sandbox-forge \
  --security-group-ids $SG --count 1 \
  --metadata-options "HttpTokens=required,HttpPutResponseHopLimit=1,HttpEndpoint=enabled" \
  --block-device-mappings "DeviceName=/dev/sda1,Ebs={VolumeSize=20,VolumeType=gp3,DeleteOnTermination=true}" \
  --tag-specifications "ResourceType=instance,Tags=[{Key=Name,Value=sandbox-forge}]" [--dry-run]

# 5. Fixed IP
aws ec2 allocate-address --domain vpc
aws ec2 associate-address --instance-id <id> --allocation-id <alloc-id>

# 6. Put the code and secrets on the server, then run the installer (see section 4)
ssh -i ~/.ssh/sandbox-forge.pem ubuntu@<elastic-ip>
scp -i ~/.ssh/sandbox-forge.pem backend/.env ubuntu@<elastic-ip>:/tmp/backend.env
```

If your home IP changes, SSH stops working because the firewall only allows the old address. Update it with `aws ec2 authorize-security-group-ingress` for the new IP and `revoke-security-group-ingress` for the old one.

## Day to day

| Task | Command |
| --- | --- |
| Deploy new code | `sudo bash /opt/sandboxforge/deploy/update.sh` |
| Backend logs | `journalctl -u sandboxforge-backend -f` |
| Frontend logs | `journalctl -u sandboxforge-frontend -f` |
| Proxy status | `sudo systemctl status caddy` |
| Restart | `sudo systemctl restart sandboxforge-backend sandboxforge-frontend` |

## Saving credits

- **Stop** the instance when you are not using it (EC2 → Instance state → Stop). Do not terminate it. The Elastic IP keeps the address, and the storage and IP cost a little while it is stopped.
- Set a budget alarm in Billing so you hear about surprises early.
- Free plan access ends when the credits run out or the free period ends, so do not rely on this being up after that.
- Each Gemini call counts against your key's quota, and the free tier is small.

## Tearing it down

Terminate the instance, release the Elastic IP, and delete any leftover volume. Check Billing afterwards that nothing is still running.

## Troubleshooting

- **Certificate or "connection refused" errors:** confirm ports 80 and 443 are open to `0.0.0.0/0` in the security group, then `journalctl -u caddy`.
- **Runs fail with "permission denied" on Docker:** the `sandboxforge` user must be in the `docker` group. Re-run `setup.sh`, then restart the backend.
- **The page loads but runs never start:** open the browser's developer tools → Network → WS and look at the status of `/ws/agent`.
- **Build runs out of memory:** check swap is on with `swapon --show`.
