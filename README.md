# The Devil's Toys campaign importer kit

Turn adventure PDFs, notes, maps, and other resources into a campaign ZIP for [The Devil's Toys](https://github.com/tpskowski/the-devils-toys).

## Using this with an agent

1. Download or clone this repo, open the folder in your coding agent, and make sure Node.js 22.5 or newer is installed.
2. Give the agent your PDFs or other resources. Name the game system if you have one.
3. Ask the agent to build and check a campaign bundle. If you have a local instance, give it the URL and a test room so it can verify the import.
4. For local play, tell the agent which room to load. For remote play, ask for the finished ZIP and import it through **Room Config → Campaign** on your server.

[Manual steps](MANUAL.md)

## Experimental standalone checker and builder

The companion tabletop's `experimental/rust-port` branch provides a single `devils-toys` executable for both commands. With that executable on your PATH you can check and build without installing Node.js.

```sh
devils-toys campaign check campaigns/sample-vaults-under-vane
devils-toys campaign build campaigns/sample-vaults-under-vane --out dist
```

Use the [manual](MANUAL.md#standalone-tools) for version pairing and system-specific checks. The existing Node commands remain available.
