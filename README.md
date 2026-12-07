# api-mock-server

A mock REST API from one file. Point it at a YAML or JSON description of your
routes and it serves them, with configurable latency, a chance of failure, and a
log of every request. One dependency (`yaml`), no framework.

![A session](docs/screenshots/01-terminal.png)

## What it does

- **Routes live in a file.** Method, path, status, body and headers per route.
  `:id` in a path is a parameter, and `:id` inside a body string is substituted
  from it, so `/api/invoices/:id` can echo the id it was given.
- **Latency is simulated, not faked.** `latency: 120` is exactly 120ms; `{min:
  40, max: 180}` picks a value in the range for every request, so a loading
  state gets exercised instead of assumed.
- **Failures are injected where you ask for them.** A global `errorRate`, or a
  per-route one, answers with the route's `errorStatus`. A route that fails half
  the time is how you find out whether the client retries.
- **A path that exists for another method is a 405, with `Allow`.** The
  difference between "wrong method" and "no such endpoint" is the difference
  between a client bug and a missing mock.
- **Every request is logged.** A bounded in-memory ring for the terminal, plus
  optional JSONL for a test or a dashboard.
- **The config is validated at start-up.** A path without a leading slash or an
  error rate of 2 fails immediately with the file name and the route index,
  instead of a 500 when someone finally calls that route.

## Stack

| Layer | Choice |
| --- | --- |
| Runtime | Node.js 20+ (ES modules) |
| Config | YAML or JSON via the `yaml` package |
| Server | `node:http`, no Express |
| Tests | `node:test`, 33 tests |

## Requirements

- Node.js 20 or newer

## Run it locally

```bash
git clone <this-repo> api-mock-server && cd api-mock-server
npm install
npm start                       # serves mocks/example.yaml on :4010
```

```bash
curl -s localhost:4010/api/invoices | jq '.data[0]'
curl -s localhost:4010/api/invoices/1042 | jq '.lines'
curl -si localhost:4010/api/invoices -X DELETE | head -3     # 405 with Allow
```

Overrides without editing the file:

```bash
node bin/api-mock.js serve --file=mocks/example.yaml --latency=200-600 --fail=0.1 --log=requests.jsonl
node bin/api-mock.js validate --file=mocks/example.yaml
```

Everything in `mocks/` is invented: a fake invoicing API with fake clients on
example domains.

## The mock file

```yaml
port: 4010
latency: { min: 40, max: 180 }
errorRate: 0.02

routes:
  - method: GET
    path: /api/invoices/:id
    body:
      id: ":id"          # filled from the path
      status: sent

  - method: POST
    path: /api/invoices
    status: 201
    body: { created: true }

  - method: GET
    path: /api/reports/monthly
    errorRate: 0.5        # this route fails half the time
    errorStatus: 503
    body: { month: "2026-11", revenue: 128400 }
```

`delay: 25` on a single route overrides the global latency for that route,
which is how you make one endpoint slow without making all of them slow.

## Layout

```
bin/api-mock.js     CLI: serve, validate, help
src/config.js       load, validate and normalise the mock file
src/router.js       :param matching, 404 and 405 helpers
src/responder.js    body templating, latency, error injection
src/logger.js       bounded request log + JSONL writer
src/server.js       createMockServer(config) -> http.Server
```

`createMockServer` is a plain function of its config, so a test builds one on
port 0 and never touches the CLI or the filesystem.

## Tests

```bash
npm test
```

33 tests, all against a real HTTP server on an ephemeral port.

| File | Covers |
| --- | --- |
| `config.test.js` | YAML and JSON parsing, method and status defaults, missing routes, bad paths, unknown methods, error-rate bounds, latency shapes, the file name in every error |
| `router.test.js` | Literal and parameterised matches, percent-decoding, misses, allowed methods, nested body substitution, unknown placeholders, latency bounds, dice-based failure |
| `server.test.js` | 200 list, parameterised route, 201 create, 204 with no body, 405 with `Allow`, 404 shape, injected 503, the delay really takes time, every request logged, the ring buffer drops old entries |
| `cli.test.js` | Usage, a valid file, a missing file, a broken config with the reason, an unknown command |

## Decisions worth arguing about

- **No Express.** Routing here is forty lines of string comparison. A framework
  would add a dependency to save nothing.
- **Bodies are data, not templates with logic.** Only `:param` substitution, so
  a mock file cannot execute anything and stays readable in a pull request.
- **Latency applies per request, not per route.** Two calls to the same route
  take different times, which is what a real network does and what a spinner
  needs to be tested against.
- **JSONL rather than a database.** A log you can `tail`, `jq` and delete.
- **Validation at start-up is strict.** A mock file that half works is worse
  than one that refuses to start, because the failure shows up in the client.

## If this went to production (as a team tool)

Add response sequences (a route that answers differently on the second call),
request-body matching for POSTs, a `--watch` mode that reloads on file change,
and scenario switching over HTTP so a test can flip the API into "everything is
down" without a restart.

## License

MIT. See [LICENSE](LICENSE).
