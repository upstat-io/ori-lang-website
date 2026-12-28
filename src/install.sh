#!/bin/sh
# Installs Ori. It downloads a release from GitHub, compares its checksum, checks that
# it runs here, and puts the program `ori` into ~/.local/bin. It changes nothing else.
#
#     curl -fsSL https://ori-lang.com/install.sh | sh
#     curl -fsSL https://ori-lang.com/install.sh | sh -s -- --version 0.1.0

RELEASES=https://github.com/upstat-io/ori-lang/releases
SYSTEM=x86_64-unknown-linux-gnu

stop() {
    echo "error: $1" >&2
    exit 1
}

load() {
    curl --proto '=https' --tlsv1.2 -fsSL "$RELEASES/$1" ||
        stop "cannot download $RELEASES/$1"
}

main() {
    set -eu
    if [ $# = 0 ]; then
        from=latest/download
    elif [ $# = 2 ] && [ "$1" = --version ]; then
        from=download/v${2#v}
    else
        stop "the only option is --version, followed by a version such as 0.1.0"
    fi
    machine="$(uname -s) $(uname -m)"
    [ "$machine" = "Linux x86_64" ] ||
        stop "Ori runs on x86-64 Linux so far, and this is $machine"

    sums=$(load "$from/SHA256SUMS")
    name=$(printf '%s\n' "$sums" |
        sed -n "s/^[0-9a-f]\{64\}  \(ori-[0-9.]*-$SYSTEM\)\.tar\.gz\$/\1/p")
    [ -n "$name" ] || stop "$RELEASES/$from has no program for x86-64 Linux"
    version=${name#ori-}
    version=${version%"-$SYSTEM"}

    folder=${HOME:?}/.local/bin
    mkdir -p "$folder"
    # In the same folder, so that the program is moved into place in one step.
    scratch=$(mktemp -d "$folder/.ori.XXXXXX")
    trap 'rm -rf "$scratch"' EXIT
    trap 'exit 1' HUP INT TERM
    echo "Ori is experimental."
    echo "Downloading Ori $version"
    load "download/v$version/$name.tar.gz" > "$scratch/$name.tar.gz"
    (cd "$scratch" && printf '%s\n' "$sums" | grep -F "  $name.tar.gz" |
        sha256sum -c -) > "$scratch/compared" 2>&1 ||
        stop "$name.tar.gz does not match the checksum of the release"
    tar -xzf "$scratch/$name.tar.gz" -C "$scratch" "$name/bin/ori"
    said=$("$scratch/$name/bin/ori" -V) ||
        stop "this program does not run here. It needs glibc 2.34 or newer"
    mv -f "$scratch/$name/bin/ori" "$folder/ori"
    echo "Installed $said as $folder/ori"

    # When ori compiles the smallest program, it says what it still needs. That program
    # names the C library, or else ori would ask for a C compiler as well.
    cat > "$scratch/first.rs" << 'END'
#![no_std]
#![no_main]

#[link(name = "c")]
unsafe extern "C" {}

#[unsafe(no_mangle)]
extern "C" fn main() -> i32 {
    0
}
END
    if RUSTC_BOOTSTRAP=1 "$folder/ori" -Z unstable-options -C panic=immediate-abort \
        -o "$scratch/first" "$scratch/first.rs" && "$scratch/first"; then
        echo "It has compiled a first program. What to do next: https://ori-lang.com/try/"
    else
        echo "It cannot compile a program here yet. The error above says what it needs"
    fi
    case $(command -v ori) in
        "$folder/ori") ;;
        "") echo "Your shell does not find it yet. Add $folder to your PATH" ;;
        *) echo "Your shell finds another one first: $(command -v ori)" ;;
    esac
}

# Nothing happens before the last brace is here, so half a script does nothing.
{ main "$@"; }
