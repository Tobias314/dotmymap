# DotMyMap

Photograph a map, such as a trailhead board, match a few points, and see your live position as a dot on the photo.

It is an installable web app for Chrome on Android. There is no backend and no account: photos, points and positions stay on the device. The only outside requests are OpenStreetMap tiles, loaded for "Pick on map" and as the background while navigating, after asking for permission.

## Run it

Needs a current Node.js LTS release or newer.

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # type check + production build in dist/
npm run preview    # serve the production build on http://localhost:4173
```

The service worker only runs in the production build, so use `build` and `preview` to test offline behaviour.

### At a desk: developer mode

Add `?dev=1` to the address, for example `http://localhost:5173/?dev=1`. A purple "Simulated GPS" button lets you set or step the position, change the accuracy, and simulate a denied permission or lost signal. It works in production builds too. Remove `?dev=1` to use the real GPS.

### On a phone

Browsers only provide the location on HTTPS pages or `localhost`, so `http://192.168.x.x` does not work. Either deploy the app, or forward the port over USB:

1. Enable USB debugging on the phone and connect it.
2. Run `npm run preview`, then `adb reverse tcp:4173 tcp:4173`.
3. Open `http://localhost:4173` in Chrome on the phone.

## Deploy it

Run `npm run build` and upload `dist/` to any static host with HTTPS (GitHub Pages, Netlify, Cloudflare Pages, your own server). All URLs are relative, so it also works in a subfolder, and no redirect rules are needed.

- Don't let the host cache `sw.js` for long, or updates arrive late.
- Don't set `Referrer-Policy: no-referrer`. OpenStreetMap's tile servers reject requests without a referrer.
- Saved maps belong to the address. Moving to another domain starts with an empty library.

### GitHub Pages

Every push to `master` runs the tests and deploys to https://tobias314.github.io/dotmymap/ (see `.github/workflows/deploy.yml`). The workflow reads the legal notice details from the repository secrets `PROVIDER_NAME`, `PROVIDER_ADDRESS` and `PROVIDER_EMAIL`.

### Legal notice

The app has a "Legal notice and privacy" page. Before you host it, copy `.env.example` to `.env.local`, fill in your details and rebuild. The file is ignored by git, so the details appear in the built app but not in the repository. The privacy text assumes GitHub Pages; change `src/screens/legal.ts` if you host elsewhere.

To install it, open the site in Chrome and choose "Install app" or "Add to Home screen" from the menu.

## Getting an accurate map

- Photograph the map straight on, filling the frame.
- Spread the points out towards the corners, not along one line.
- Use at least 4 points. With 2 or 3 the fit is always exact, so the app cannot tell you whether a point is wrong.
- Maps that are not drawn to scale, such as panoramas, will not line up well.

## Photo on OpenStreetMap

While navigating, the photo lies on top of OpenStreetMap, rotated and stretched so that north is up. The "Photo" button hides or shows it. When you are offline or have declined OpenStreetMap, the app shows just the photo, the way it was taken.

Turn the map with two fingers, or by dragging with the right mouse button. A compass appears while the map is turned; tap it to undo that. Navigation uses MapLibre because Leaflet, which "Pick on map" uses, can't rotate.

## How it works

| Folder | Contents |
| --- | --- |
| `src/geo` | Coordinate conversion, fits and calibration. Pure, no browser APIs |
| `src/viewer` | Pan, zoom and rotation maths (pure), the photo canvas for calibration and the navigation map |
| `src/location` | Real and simulated GPS, averaging, wake lock |
| `src/storage` | IndexedDB |
| `src/image` | Decoding, rotating and downscaling photos |
| `src/screens`, `src/ui` | Screens and shared interface parts |

Points are converted to metres around the first control point. Two points give a similarity transform (scale, rotation, translation). Three or more give a least-squares affine transform, unless they are nearly collinear; then the app warns and falls back to a least-squares similarity. Only the points are stored, and the transform is recomputed when a map is opened.

To add a homography, write the fit in `src/geo/fit.ts`, return it as a `PlaneTransform`, and select it in `calibrate()`. The rest of the app only uses that interface, and `src/viewer/navMap.ts` places the photo by its four corners.

OpenStreetMap tiles are never precached or stored by the service worker, in line with the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/).

## Licence

[MIT](LICENSE). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
