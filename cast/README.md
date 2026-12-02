# Cast: digital characters

Reusable people shared by every project. Use one in a project's `prompts.json` as
`"characters": { "host": "@cast:nadia" }`; shots whose `subject` (or `refs`) is that
character send their reference images to the video model so the face stays the same.

| Kind | Who | Reference images | Consent |
|---|---|---|---|
| `self` | You (your digital twin) | Real photos in `refs/private/` (never committed) | Required in `profile.json` |
| `real-person` | Anyone else | Real photos in `refs/private/` (never committed) | Required, from them |
| `synthetic` | AI-generated person | Generated with `cast portrait`, committed in `refs/` | Not needed; label as AI |

```bash
npm run clip -- cast list
npm run clip -- cast new <name> --kind synthetic|self|real-person
npm run clip -- cast show <name>
npm run clip -- cast portrait <name> --yes   # synthetic only, ~$1 budgeted
```

## Your digital twin (`cast/me`)
1. Put 3-6 clear, well-lit photos of yourself in `cast/me/refs/private/`: front, three-quarter
   and profile, neutral background, no sunglasses, the outfit you want to appear in.
2. In `cast/me/profile.json`, write your description and replace `"consent": null` with
   `{"given_by": "<your name>", "date": "YYYY-MM-DD", "scope": "own channel and agency work"}`.
3. Check with `npm run clip -- cast show me`.

Photos in `refs/private/` stay on the machine where you put them. This container is wiped
between sessions, so keep the originals on your own computer and copy them in when needed.

## Rules
- The owner's twin (`me`) is for the agency's own marketing, labelled as AI. Never use any
  AI person as a customer or testimonial in client ads (UK DMCC Act fake-review ban).
- Never put a real person in the cast without their recorded consent.
- Never present a synthetic person as a real customer or testimonial.
- Follow each platform's AI-disclosure rules for realistic AI people.
