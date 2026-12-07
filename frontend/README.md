# Song Insight frontend

Vite + React + TypeScript, Tailwind CSS v4, react-router and shadcn/ui.

## Run

The gateway must be running on http://localhost:9090.

```sh
npm install
npm run dev        # http://localhost:5173
```

The gateway sends no CORS headers, so the dev server proxies `/songs/*` to
`http://localhost:9090` (see `vite.config.ts`). `npm run preview` uses the same
proxy for the production build.

## Scripts

| Command             | What it does                    |
| ------------------- | ------------------------------- |
| `npm run dev`       | Dev server with the proxy       |
| `npm run typecheck` | TypeScript check (`tsc -b`)     |
| `npm run lint`      | oxlint                          |
| `npm run build`     | Type check and production build |
| `npm run preview`   | Serve `dist/` with the proxy    |

## Configuration

`src/config.ts` holds the API base (`API_BASE_URL`, empty means same origin),
the 130 second request timeout, the 8 MB limit and the allowed extensions.

## Design rules

Helvetica only, black, white and greys only, flat (no shadows, gradients or
rounded corners). The shadcn theme tokens in `src/index.css` are all greyscale,
and a global rule forces `border-radius: 0` and `box-shadow: none`.
