# Food List Page Template

[繁體中文](README.md) | English

Turn the places you have saved into a web page you can share. It runs on GitHub Pages and needs no server, database, or API key.

The page itself is currently in Traditional Chinese. This guide gives the Chinese button names with an English translation.

## Features

- Filter by category, price, area, and whether a place is open now; search names, tags, and notes
- See places on a map and sort them by straight-line distance
- Works on phones, with light and dark themes
- Paste a Google Maps place or list link and let an AI agent add the places
- Uses the free OpenStreetMap by default, with Google Maps as an option

## Quick start

1. On this project's page, click "Fork" or "Use this template" to create your own repository.
2. In the new repository, go to "Settings → Pages". Set Source to "Deploy from a branch", set Branch to `main` and `/ (root)`, then click "Save".
3. Wait a few minutes, then open `https://<account>.github.io/<repository>/`.
4. Edit `config.js` to set your own title and starting points.
5. Add places as described in the next section.

> [!IMPORTANT]
> On a free GitHub account, Pages requires a public repository. Anyone can see your places, notes, and settings.

## Adding places

### Option 1: Use an AI agent

You need Git, Python 3, and an agent that reads `AGENTS.md` or `CLAUDE.md`, such as Claude Code or Codex.

1. Clone your repository:

   ```bash
   git clone https://github.com/<account>/<repository>.git
   ```

2. Open the agent in the repository folder and paste a link:

   ```text
   Add this place https://maps.app.goo.gl/…
   Note: recommended by a friend, book ahead
   ```

   ```text
   Add everything in this list https://maps.app.goo.gl/…
   ```

3. Read the agent's report and check the names, opening hours, and prices.

Notes:

- The agent pushes to GitHub when it finishes. To review first, add "don't publish yet".
- The list must be shared so that anyone with the link can view it. Places already on your page are skipped.
- More places take more time and agent usage. The cost depends on the agent service you use.

#### Adding new places regularly

The first time you use it, the agent asks for the link to your Google Maps list. After adding the places, it asks whether you want a schedule that regularly adds new places from the list. No schedule is created until you agree.

You can also ask for it later:

```text
Set up a schedule to sync my list
```

- The agent needs a built-in scheduling feature.
- For a schedule that runs locally, your computer must be on at that time.
- Every run uses agent usage, even when there are no new places.
- A schedule only adds places. It never changes or deletes them.
- The list link is kept only in the schedule, not in the public project.

### Option 2: Use the page's edit mode

1. Add `?edit` to the end of the address, for example `https://<account>.github.io/<repository>/?edit`.
2. Click "新增店家" (Add place), paste the full Google Maps address, and click "儲存" (Save). Add the category, price, and hours later with "編輯" (Edit) on the place.
3. Click "下載 places.json" (Download places.json).
4. Click "上傳到 GitHub" (Upload to GitHub), drop in the file, then click "Commit changes".

Notes:

- The full address is the `https://www.google.com/maps/place/…` shown in a desktop browser's address bar. Edit mode cannot read `maps.app.goo.gl` short links.
- Changes stay in your browser until you upload them.
- Other people can open `?edit`, but they cannot change your page without access to your GitHub repository.

### Option 3: Sign in and add it on the page

After setting up [Cloudflare sync](docs/sync.en.md), you can sign in, paste the link of a place, or import new places from your Google Maps list. There is no file to download and nothing to push to GitHub. This also works on a phone.

### Option 4: Edit the file directly

Edit `places.json`. See [Place data format](docs/data-format.en.md).

## Changing places and categories

We recommend using an agent. It updates the places and settings together, then checks the format.

### Use an AI agent (recommended)

Open your agent in the project folder and say what to change:

```text
Change the categories of "Some Place" to 串燒 and 宵夜
```

```text
Delete "Some Place"
```

```text
Rename the category "西式" to "Western" and update the places too
```

```text
Add a category "Vegetarian" and list the places that fit for me to confirm
```

### Change a place yourself

1. Add `?edit` to the end of the address, find the place, and click "編輯" (Edit).
2. Change the fields. You can pick several categories. The first is the main one and sets the color.
3. Click "儲存" (Save). To delete the place, click "刪除" (Delete), then "確定刪除？" (Confirm).
4. Click "下載 places.json" (Download), then upload the file to GitHub.

### Change categories yourself

Categories are in `categories` in `config.js`, written as `name: 'color', // description`. Agents use the description to decide where a new place belongs.

- Add: add a line with a name, color, and description.
- Rename: replace the old name in both `config.js` and `places.json`. If you change only `config.js`, existing places keep the old name.
- Delete: move its places to another category first, then delete the line.

## Settings

All settings are in `config.js`.

| Setting              | Description                                                                                 | Default             |
| -------------------- | ------------------------------------------------------------------------------------------- | ------------------- |
| `title`              | Page title                                                                                  | `我的口袋名單`      |
| `startPoints`        | Starting points for distances, the first is the default; `[]` uses the center of all places | Taipei Main Station |
| `categories`         | Categories and their colors                                                                 | Thirteen categories |
| `prices`             | Price ranges per person                                                                     | Four ranges         |
| `currency`           | Currency symbol                                                                             | `$`                 |
| `timeZone`           | Time zone used to tell whether a place is open                                              | `Asia/Taipei`       |
| `googleMapsKey`      | Google Maps API key, optional                                                               | Empty               |
| `googleListPhotos`   | Whether the list shows Google photos; only applies with a key                               | `true`              |
| `syncUrl`            | Address of the sync service; empty turns it off                                             | empty               |
| `language`, `region` | Language and region for Google Maps                                                         | `zh-TW`, `TW`       |

To mark places as visited, write notes, and add and delete places on the page, see [Cloudflare sync](docs/sync.en.md).

Before using Google Maps, read [Google Maps setup](docs/google-maps.en.md). A key without usage and referrer limits can be abused and cost you money.

## Preview on your computer

Run this in the repository folder:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Opening the `index.html` file directly does not work.

## Development

You need this section only to change the code. Using the page and adding places require none of these tools.

You need Node.js and [uv](https://docs.astral.sh/uv/). Install once:

```bash
npm install
```

Format all files:

```bash
npm run format
```

Check without changing anything:

```bash
npm run format:check
```

Prettier formats JavaScript, CSS, HTML, and Markdown. Ruff formats Python. `places.json` is written by the tools and is not formatted.

## Project structure

| Path                                                | Purpose                                                                            |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `config.js`                                         | Page settings                                                                      |
| `places.json`                                       | Place data                                                                         |
| `index.html`, `app.js`, `style.css`                 | The page itself                                                                    |
| `privacy.html`                                      | Privacy and data sources                                                           |
| `AGENTS.md`, `CLAUDE.md`                            | Rules for AI agents, with an English translation in [`AGENTS.en.md`](AGENTS.en.md) |
| `tools/`                                            | Tools that read links and add and check places                                     |
| `docs/`                                             | Detailed documentation                                                             |
| `worker/`                                           | Optional sync service that runs on Cloudflare                                      |
| `*.en.md`                                           | English documentation                                                              |
| `vendor/`                                           | Bundled copy of the Leaflet map library                                            |
| `package.json`, `ruff.toml`, and other config files | Formatter settings for development                                                 |

## Known limitations

- Without [Cloudflare sync](docs/sync.en.md), the page does not check Google Maps lists by itself. When a list has new places, give the agent the link again or ask it to set up a schedule.
- Places removed from a Google list are not removed from the page.
- Lists are read through an internal Google Maps address that has no official documentation. It may stop working if Google changes it.
- Opening hours and prices can be out of date. Check before you go.

## Credits

- Map data: [OpenStreetMap](https://www.openstreetmap.org/copyright)
- Map library: [Leaflet](https://leafletjs.com/), licensed under [`vendor/LICENSE-leaflet.txt`](vendor/LICENSE-leaflet.txt)
- Colors: [Flexoki](https://github.com/kepano/flexoki)

## License

This project uses the [MIT License](LICENSE). Leaflet in `vendor/` keeps its own license.
