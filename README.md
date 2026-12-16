# Godspeed

An After Effects panel for faster everyday layer work: create, anchor, align, fit, organize and build backgrounds.

> [!NOTE]
> Godspeed is in beta. Expect changes between versions, and report anything that breaks in [Issues](https://github.com/shawnfrostdev/Godspeed/issues).

## Features

- **Layer creation**: null, adjustment, solid, shape, text and camera layers, placed above the selection and timed to it. A new null also becomes the parent of the selected layers.
- **Anchor point grid**: move the anchor point to any of 9 positions without moving the layer.
- **Align and fit**: align layers to the selection or the composition, and fit them to the comp width, height or both.
- **Organize**: add the standard project folders (Audios, Clips, Comps, Creatives, Footages, Icons, Images, Overlays, Solids).
- **Explode Text**: split a text layer into one layer per word, each kept in its original position.
- **Fractal Dots** (Background tab): build an animated dot background above the selected layers. Change it from the Properties panel with nine controls: BG Color, Dots Color, Dots Opacity, Grid Spacing, Ball Size, Noise Scale, Noise Contrast, Noise Brightness and Evolution Speed.
- **Automatic updates**: when a new release is published, the panel offers to install it in one click.

## Requirements

- Adobe After Effects 2017 (14.0) or later, on macOS or Windows
- Unsigned CEP extensions allowed (see step 2 of [Installation](#installation))

## Installation

1. Download `Godspeed-<version>.zip` from the [latest release](https://github.com/shawnfrostdev/Godspeed/releases) and unzip it. You get a folder named `Godspeed`.

2. Allow unsigned extensions. Godspeed is not signed, so After Effects loads it only with debug mode on.

   macOS, in Terminal:

   ```bash
   for v in 9 10 11 12 13; do defaults write com.adobe.CSXS.$v PlayerDebugMode 1; done
   ```

   Windows, in Command Prompt:

   ```bat
   for %v in (9 10 11 12 13) do reg add HKCU\Software\Adobe\CSXS.%v /v PlayerDebugMode /t REG_SZ /d 1 /f
   ```

3. Move the `Godspeed` folder into the extensions folder:

   | System | Folder |
   | :--- | :--- |
   | macOS | `~/Library/Application Support/Adobe/CEP/extensions/` |
   | Windows | `%APPDATA%\Adobe\CEP\extensions\` |

4. Restart After Effects and open **Window > Extensions > Godspeed**.

## Updating

After the first install, you don't need to download anything by hand. When the panel opens and a newer release exists, it shows an **Update available** dialog with the release notes:

- **Update** downloads and installs the new version. Restart After Effects to finish.
- **Later** closes the dialog. It appears again the next time the panel opens.

If an update fails, the dialog offers **Download Manually**, which opens the release page.

## Usage

Most buttons act on the active composition and its selected layers:

- **With layers selected**: new layers and backgrounds are placed directly above the topmost selected layer and span the selection's time range.
- **With nothing selected**: they go on top of the comp and span its full length.

Every action is a single undo step in After Effects.

## Releasing an Update

Maintainers publish updates with one command from the repository root. It requires the [GitHub CLI](https://cli.github.com/) signed in as `shawnfrostdev`, and a clean working tree.

```bash
sh scripts/release.sh 0.2.0 "What changed in this version"
```

The script:

- sets the version in `CSXS/manifest.xml`
- commits and tags the release (`v0.2.0-beta` during the beta)
- pushes, and publishes a GitHub release named "Godspeed 0.2.0 Beta" with `Godspeed-0.2.0.zip` attached

Installed panels see the new release the next time they open. To publish stable releases after the beta, set `CHANNEL=""` in [scripts/release.sh](scripts/release.sh).

## Project Structure

| Path | Description |
| :--- | :--- |
| `CSXS/manifest.xml` | Extension manifest and version |
| `index.html`, `css/style.css` | Panel layout and styles |
| `js/main.js` | Button handlers that call the host script |
| `js/updater.js` | Update check, dialog and installer |
| `jsx/hostscript.jsx` | ExtendScript that does the work inside After Effects |
| `scripts/release.sh` | Release script (left out of release zips) |

## Contributing

Bug reports and suggestions are welcome in [Issues](https://github.com/shawnfrostdev/Godspeed/issues).

## License

No license has been chosen yet, so all rights are reserved by the author.
