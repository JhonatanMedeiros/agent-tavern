#!/usr/bin/env bash
# Use the minimum supported Orca on Linux x64 without starting a desktop session.
set -euo pipefail
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
version=1.4.320
commit=c8fecc7869c364120d9b0c0b45bdf128e4a5a538
curl -fsSL --retry 3 "https://github.com/stablyai/orca/releases/download/v$version/orca-server-linux-x64.tar.gz" -o "$dir/server.tar.gz"
echo "a5978ee988f7ee8d1604d9f41aab8b773cfbff0ab03c5053dc051f76d3823213  $dir/server.tar.gz" | sha256sum -c -
tar -xzf "$dir/server.tar.gz" -C "$dir"

# The server archive omits the CLI's plugin typings and test hooks.
for file in declarative/orca{,-components,-components-layout,-components-data}.d.ts \
            declarative/orca-{test-hooks,test-register,runtime,testing}.mjs \
            types/orca-{host,frame,services,testing,worker}.d.ts; do
  curl -fsSL --retry 3 --create-dirs "https://raw.githubusercontent.com/stablyai/orca/$commit/resources/plugins/$file" \
    -o "$dir/resources/plugins/$file"
done
cli="$dir/orca-server-$version-linux-x64/bin/orca-ide"
"$cli" plugin validate .
"$cli" plugin check .
"$cli" plugin types .
