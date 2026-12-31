$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
$previous = $env:CARGO_ENCODED_RUSTFLAGS
try {
    $env:CARGO_ENCODED_RUSTFLAGS = @("--remap-path-prefix=$env:USERPROFILE=home","--remap-path-prefix=$PSScriptRoot=web") -join [char]31
    cargo build --manifest-path core/Cargo.toml --locked --release --target wasm32-unknown-unknown
    if ($LASTEXITCODE -ne 0) {throw 'WebAssembly compilation failed'}
    Copy-Item -LiteralPath 'core/target/wasm32-unknown-unknown/release/hive_web.wasm' -Destination 'public/core.wasm' -Force
} finally {
    $env:CARGO_ENCODED_RUSTFLAGS = $previous
    Pop-Location
}
