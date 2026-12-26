# Cloudflare sync

[中文](sync.md)

Optional. Once signed in, you can mark places as visited, rate whether they are worth going again, and write notes with photos, and every device stays in sync. Friends can sign in too and keep their own marks. You can also move the places here and add new ones on the page without pushing to GitHub. The data lives in your own Cloudflare account.

## Who can do what

| Action                                                  | You | Friends who are signed in | Everyone else |
| ------------------------------------------------------- | --- | ------------------------- | ------------- |
| See everyone's visited marks, ratings, notes and photos | Yes | Yes                       | No            |
| Write their own                                         | Yes | Yes                       | No            |
| Change someone else's                                   | No  | No                        | No            |
| Add, change, delete and restore places                  | Yes | No                        | No            |
| Add and remove friends, replace their passwords         | Yes | No                        | No            |

Places you rate with a thumbs down (「拉」) are hidden from your own list and map, and nobody else is affected. Each press of the button at the top moves to the next setting: 「隱藏我不推薦」 uses only your own ratings (the default), 「隱藏有人不推薦」 hides a place if you or any friend rated it down, and off shows everything. Until a friend has saved something, there is only the first setting and off.

Delete a place only to hide it from everyone. Once a place has been removed from your Google Maps list, its card ends with 「刪除」 (see [When you remove a place from Google Maps](#when-you-remove-a-place-from-google-maps)). To delete any other place, add `?edit` to the address, open the card and press 「從名單刪除」. Deleted places disappear from the page for everyone, but their data is kept and is still public.

You can therefore always undo it, and a scheduled list sync will not add the place back. To remove a place completely, ask your agent.

## Setup

You need Node.js 22.19 or later and a Cloudflare account. Run every command in the `worker` folder.

1. Install the tool and sign in:

   ```bash
   npm install
   npx wrangler login
   ```

2. Create the database:

   ```bash
   npx wrangler d1 create food-list-sync
   ```

3. Edit `wrangler.jsonc`:

   - `database_id`: the ID printed in the previous step.
   - `ALLOWED_ORIGINS`: your site, such as `https://<account>.github.io`, without a path.

4. Create the table and deploy:

   ```bash
   npx wrangler d1 migrations apply DB --remote
   npx wrangler deploy
   ```

5. Set the sync password. It needs at least 20 characters; let a password manager create and keep it:

   ```bash
   npx wrangler secret put SYNC_KEY
   ```

6. Put the address printed by the deployment in `syncUrl` in `config.js`, such as `https://food-list-sync.<name>.workers.dev`, and push to GitHub.
7. Open the page, press 「登入」 at the top right and enter the sync password. Do this once per device.

## Deploy from GitHub automatically (optional)

After the setup above, GitHub can deploy for you whenever you push a change in `worker/`, so you no longer run the commands yourself. Without this, changes in `worker/` do not go live on their own.

1. Open Cloudflare's [API tokens page](https://dash.cloudflare.com/?to=/:account/settings/api-tokens), select "Create token", then "Start from scratch" with an account policy.
2. Select only two permissions: "Editor" for "Workers" and "Edit" for "D1". You do not need the one marked "Legacy".
3. Copy the token after you create it; it is shown only once. The account ID is on Cloudflare's "Workers & Pages" page.
4. In the GitHub project, open "Settings" → "Secrets and variables" → "Actions" and add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
5. Open the project's "Actions" page. If the project is a fork, enable workflows there first.
6. Select "Deploy worker" and "Run workflow" to try it once.

- It deploys only from `main`. Changing just the page or the places does not start it.
- Each run updates the database tables and then deploys. The sync password is not affected.
- If the token has an expiry date, replace it when it expires, or deployments will fail.
- You must not write the token in any file or paste it to an agent.

## Move the places to Cloudflare

Until you do this, the places are in `places.json` and every new one has to be pushed to GitHub. To move them:

1. Sign in, press 「帳號」 at the top right, then 「搬到 Cloudflare」.
2. To change a place, open its card and press 「編輯店家資料」. You can change its name, categories, tags, price, hours, note and photo.

- The list is still public, also for people who are not signed in.
- After the move `places.json` is no longer updated. It is used only when someone opens the page for the first time and Cloudflare cannot be reached.
- Category names and colors stay in `config.js` and still have to be pushed.

### Add places

Sign in and press 「新增店家」. There are two ways:

| Way                      | How                                                                                                            |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 「在網頁加入」 (default) | Paste the Google Maps link of one place, look at the suggested categories and press 「確認加入」               |
| 「從清單匯入」           | Check your list, tick the places you want, press 「讓 AI 分類」, look at the categories and press 「確認加入」 |

The AI suggests categories and tags, and they are saved only after you confirm them. Tap one to change it, or type a new tag. The first category selected is the main one. The place is then online right away, and both ways work on a phone. Ask your agent for the hours and prices later, or fill them in with 「編輯店家資料」.

Short links shared from a phone work too. Fields for the name and location appear only when the link does not contain them.

### How the AI chooses categories

The AI looks at the type, description, a few short review quotes and hours on Google Maps, and picks from `categories` in `config.js`, using the comment after each one. For tags it prefers names already used in your list and suggests new ones only when none fits. Clearer comments give better results.

- It uses Workers AI from Cloudflare, which has a free daily allowance. On the free plan it stops when the allowance is used up and never charges you. You can then choose categories yourself or try again the next day.
- The type and review quotes are used only for this and are not saved in your list.
- The AI can be wrong. When a place cannot be read, it does not guess and asks you to choose.
- The note you wrote in the list is also given to Workers AI.

### Check a Google Maps list

Press 「新增店家」, then 「從清單匯入」. Paste the link of your list the first time:

- By hand: press 「現在檢查」 to see the new places in the list.
- Automatically: tick 「每天自動檢查」 and press 「儲存設定」. The default is 21:00 in Taiwan every day. To change it, edit `crons` in `worker/wrangler.jsonc` and deploy again.

New places wait for you to confirm them and are not public until then. The 「新增店家」 button shows how many are waiting. Press 「略過，不再列出」 for places you do not want; you can list them again later.

Places deleted on the page are not listed again. Added places have only a name, location, categories and list note.

#### When you remove a place from Google Maps

Nothing is deleted automatically. A check marks places that were in the list before and that you have since removed from it on Google Maps, and their cards get a 「刪除」 button:

1. Find them with the 「已從清單移除」 filter.
2. Open the card, press 「刪除」, then 「確定刪除？」.
3. The place and its records move to 「已刪除」, where you can press 「復原到名單」.

Places added with 「在網頁加入」 and places that were already missing before the first check are never marked. Nothing new is marked when the list cannot be read completely or reaches the limit of 500 places.

Lists and places are read through addresses Google does not document, so this may stop working. If it fails, 「上次檢查」 shows why.

### Let your agent complete new places

Open your agent in the project folder and say, for example:

```text
Add hours and prices to the new places, and categorize those without a category
```

You can also ask your agent for a schedule that completes new places regularly.

Your agent writes straight to Cloudflare, which needs the sync password. Save it yourself in `~/.config/food-list/key`, outside the project, and do not paste it to the agent:

```bash
mkdir -p ~/.config/food-list && (umask 077; cat > ~/.config/food-list/key)
```

Paste the password, press Enter, then Ctrl+D.

## Let friends sign in

1. Press 「帳號」 at the top right and change 「你的名字」 to a name your friends know.
2. Enter a name under 「新增朋友」 and press 「新增」.
3. Press 「複製網址和密碼」 and send it to your friend. The password is shown only once.

If a friend forgets the password, press 「換密碼」; the old one stops working right away. 「移除」 deletes everything the friend wrote and cannot be undone.

There can be up to 30 friends with up to 200 photos each.

Tell your friends first that everyone who is signed in can read what they write, and that you can also see it in Cloudflare.

## Notes

- Never write the sync password in any file, and do not give your own password to friends. It allows deleting places and managing friends.
- After you sign in, the password and your notes are kept in that browser. Do not sign in on someone else's device. Signing out clears them.
- If your own password leaks, repeat step 5 with a new one. The old one stops working right away.
- Each person can add up to 6 photos per place. They are shrunk before uploading; the free database holds 500 MB, usually enough for over a thousand.
- On Cloudflare's free plan, going over a daily limit pauses the service and costs nothing. The list itself keeps working.

To back up everything:

```bash
npx wrangler d1 export DB --remote --output ~/food-list-backup.sql
```

The backup contains everyone's notes and photos, so keep it outside the repository.
