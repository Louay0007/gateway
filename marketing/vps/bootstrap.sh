#!/usr/bin/env bash
# Host bootstrap for the marketing box (event-toolbox-app).
#
# Idempotent: safe to re-run. Each section checks before acting, so a failed
# run can simply be repeated instead of needing a rollback.
#
# WHY SWAP ON AN 11 GiB BOX. A Chromium render bursts to ~1 GB and Postgres
# can spike; steady state fits, but a spike on a box with no swap is an OOM
# kill, and the kernel picks the biggest process — usually Postgres.
# 4 GiB of swap converts that into a slow minute.
set -euo pipefail

echo "== swap =="
if swapon --show | grep -q '/swapfile'; then
  echo "swapfile already active"
else
  if [ ! -f /swapfile ]; then
    sudo fallocate -l 4G /swapfile
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile
  fi
  sudo swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  echo "swapfile enabled"
fi
# Low swappiness: prefer dropping cache over swapping a live service.
sudo sysctl -w vm.swappiness=10 >/dev/null
grep -q 'vm.swappiness' /etc/sysctl.conf || echo 'vm.swappiness=10' | sudo tee -a /etc/sysctl.conf >/dev/null
free -h | head -3

echo "== docker =="
if command -v docker >/dev/null 2>&1; then
  echo "docker present: $(docker --version)"
else
  sudo apt-get update -y
  sudo apt-get install -y ca-certificates curl gnupg
  sudo install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg --yes
  sudo chmod a+r /etc/apt/keyrings/docker.gpg
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update -y
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  echo "docker installed: $(docker --version)"
fi
sudo usermod -aG docker "$USER" 2>/dev/null || true

echo "== node 24 =="
if command -v node >/dev/null 2>&1 && node -e 'process.exit(Number(process.versions.node.split(".")[0])>=24?0:1)'; then
  echo "node present: $(node --version)"
else
  curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
  sudo apt-get install -y nodejs
  echo "node installed: $(node --version)"
fi

echo "== chromium deps (for Playwright render) =="
sudo apt-get install -y --no-install-recommends \
  libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 \
  libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
  libgbm1 libpango-1.0-0 libcairo2 libasound2t64 fonts-inter >/dev/null 2>&1 \
  && echo "chromium runtime deps present" || echo "WARN: some chromium deps failed (recheck before render)"

echo "== done =="
docker --version; node --version; free -h | head -3
