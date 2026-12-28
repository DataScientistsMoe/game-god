# Shared, disposable downloads. The build directory contains no archives or tool caches.
cache="${GAMEGOD_BUILD_CACHE:-$HOME/Library/Caches/GameGod/build}"
mkdir -p "$cache"
fetch() {
  local dest="$cache/$1" url="$2" hash="$3"
  if [[ ! -f "$dest" ]] || ! echo "$hash  $dest" | shasum -a 256 -c - >/dev/null 2>&1; then
    curl -fsSL --retry 2 --proto '=https' "$url" -o "$stage/download"
    echo "$hash  $stage/download" | shasum -a 256 -c -
    mv -f "$stage/download" "$dest"
  fi
  echo "$hash  $dest" | shasum -a 256 -c -
}
roslyn() {
  fetch roslyn-4.8.0.zip https://api.nuget.org/v3-flatcontainer/microsoft.net.compilers.toolset/4.8.0/microsoft.net.compilers.toolset.4.8.0.nupkg 37333f4f1e2ce55e621355d6da651dc23d4cb5f94a8f76b9478816e87f110ad9
  unzip -q "$cache/roslyn-4.8.0.zip" 'tasks/netcore/bincore/*' -d "$stage"
}
bepinex() {
  fetch bepinex-5.4.23.6.zip https://github.com/BepInEx/BepInEx/releases/download/v5.4.23.6/BepInEx_macos_universal_5.4.23.6.zip 2e711e21f6570da964fce4654b1976500dbe043f61778bce0008500078564638
  unzip -q "$cache/bepinex-5.4.23.6.zip" -d "$out"
}
