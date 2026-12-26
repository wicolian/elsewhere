type Entry = [path: string, name: string, file: string];

/** Every page, in the order of the menu. */
export const LIST = {
  "For your day": [
    ["/docs", "Start here", "start"],
    ["/docs/your-day", "Your day", "your-day"],
    ["/docs/still-works", "What still works means", "still-works"],
  ],
  "For your app": [
    ["/docs/engine", "Your first world", "engine/first-world"],
    ["/docs/engine/agents", "A world for an agent", "engine/agents"],
    ["/docs/engine/mcp", "Let any agent practise", "engine/mcp"],
    ["/docs/engine/react", "Worlds on the screen", "engine/react"],
    ["/docs/engine/api", "Every function", "engine/api"],
    ["/docs/engine/how-it-works", "How it works", "engine/how-it-works"],
    ["/docs/engine/limits", "Limits", "engine/limits"],
    ["/docs/engine/three-apps", "Three apps that took it in", "engine/three-apps"],
  ],
  "About Elsewhere": [
    ["/docs/numbers", "What we measured", "numbers"],
    ["/docs/built-with", "Built with", "built-with"],
    ["/docs/judges", "For the judges", "judges"],
  ],
} satisfies Record<string, Entry[]>;
