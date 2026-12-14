# Same Scene

A Chrome extension that opens a chat beside any YouTube or Netflix video, shared with everyone who has the extension and is watching the same thing. No invites or room links: open the video and you are in.

![Chatting beside a video, with messages about later scenes hidden](docs/chat.png)

## What it does

- **Chat about moments.** Every message remembers the point in the video it was written about. Click the time to go there.
- **No spoilers.** Messages about scenes you haven't reached stay hidden until you get there, so people at different points can share one chat.
- **See where everyone is.** A strip of the whole video shows each viewer's position and which parts got people talking.
- **Watch in sync.** Turn it on and play, pause and skip are shared. Ads and buffering on your side don't disturb the others; you catch up afterwards.
- **Private rooms, if you want one.** People who type the same room code get a chat of their own.

![Watching in sync, with the earlier messages now visible](docs/sync.png)

## Run it

You need Node 22.18 or newer and Chrome 120 or newer.

```bash
npm install
npm run build
npm run server
```

Then open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick the `dist` folder. Open a video and click the Same Scene icon.

Chats are kept in memory until you give the server a database. Copy `.env.example` to `.env` and set `MONGODB_URI` to keep them.

## Put it online

The server is a small Node app, so any host that runs a container will do:

```bash
docker build -t same-scene .
docker run -p 3000:3000 -e MONGODB_URI="..." same-scene
```

Build the extension with that address as its default, using `https`:

```bash
VITE_SERVER_URL=https://chat.example.com npm run build
```

People can also change the address in the extension's settings. The server keeps who is online in memory, so run one copy of it.

## How it fits together

| Folder | What is in it |
| --- | --- |
| `src/content.ts` | Reads and controls the video on the page |
| `src/panel` | The side panel, in React. It holds the connection to the server |
| `server` | Socket.IO server and message storage |
| `shared` | Message types and the logic both sides use |

There are no accounts. Each browser keeps a secret token, and others only see an id derived from it. The server only accepts connections from browser extensions, checks every message and limits how fast anyone can send.

`npm test` covers the server and the shared logic. Set `TEST_MONGODB_URI` to run it against a real database.

The screenshots show *Big Buck Bunny*, © Blender Foundation, [CC BY 3.0](https://peach.blender.org/about/).
