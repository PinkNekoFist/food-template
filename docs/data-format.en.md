# Place data format

[繁體中文](data-format.md) | English

Places are stored in `places.json`. The top level is an array, and each place is an object.

## Example

```json
[
  {
    "id": "example-1",
    "name": "範例小吃店",
    "lat": 25.0441,
    "lng": 121.5123,
    "city": "台北",
    "cats": ["小吃"],
    "tags": ["飯食"],
    "price": "200 以下",
    "hours": [
      "",
      "11:00-14:00 17:00-20:00",
      "11:00-14:00",
      "11:00-14:00",
      "11:00-14:00",
      "11:00-14:00",
      "11:00-20:00"
    ],
    "note": "星期日公休"
  }
]
```

## Fields

Only `name` is required. If you are not sure about a field, leave it out instead of guessing.

| Field                      | Type                 | Description                                                                                                                                |
| -------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`                     | Text                 | Place name, required                                                                                                                       |
| `id`                       | Text                 | Unique ID used to avoid duplicates; created by the tool and edit mode                                                                      |
| `placeId`                  | Text                 | Google place ID, used to show Google photos and reviews; created automatically                                                             |
| `url`                      | Text                 | Google Maps link, must start with `https://`                                                                                               |
| `lat`, `lng`               | Number               | Latitude and longitude, always together; without them the place is not on the map                                                          |
| `city`                     | Text                 | Area, for example `台北`                                                                                                                   |
| `cats`                     | Text array           | Categories; the first sets the color. If omitted, the place shows as "未分類" (uncategorized)                                              |
| `tags`                     | Text array           | More specific labels of your choice                                                                                                        |
| `price`                    | Text                 | Price per person, must exactly match an entry in `prices` in `config.js`                                                                   |
| `hours`                    | Text array           | Opening hours, see below                                                                                                                   |
| `addr`, `tel`              | Text                 | Address and phone number                                                                                                                   |
| `note`                     | Text                 | Note, shown publicly                                                                                                                       |
| `photo`                    | Text                 | Path to a photo, for example `photos/abc.jpg`                                                                                              |
| `source`                   | Text                 | `web` for places added on the page, which list checks never mark as removed; without it, the place counts as added from a Google Maps list |
| `rate`, `reviews`, `rated` | Number, number, text | Your own rating, number of ratings, and rating date, optional                                                                              |

Use photos you took yourself or have permission to use. Do not store photos, reviews, ratings, or review counts from Google Maps.

## Opening hours

`hours` must have exactly seven entries, from Sunday to Saturday, in 24-hour time.

| Case                                  | Format                      |
| ------------------------------------- | --------------------------- |
| One period                            | `"11:00-20:00"`             |
| Several periods, separated by a space | `"11:00-14:00 17:00-21:00"` |
| Open past midnight                    | `"18:00-02:00"`             |
| Closed                                | `""`                        |
| Unknown for the whole week            | Leave out the `hours` field |

## Checking the format

```bash
python3 tools/store.py check
```

If something is wrong, the tool lists the place and the field.
