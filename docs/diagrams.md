# PhotoMorph v2: architecture diagrams

Locked on 2026-12-13, updated for decision 0006 (no Arcjet) and after Phase 2 (see `LOCKED.md`). Viewer page with copy buttons: https://claude.ai/artifact/VjLCZW6yu1zNRzEq7WZCsd (private).

**Importing into Excalidraw:** More tools → **Mermaid to Excalidraw**. Paste one block at a time, because Excalidraw takes one diagram per paste. Flowcharts, sequence diagrams and class diagrams become editable shapes.

## 1. Tech stack

```mermaid
flowchart TB
  subgraph hosting["Hosting and services (all free, never billed)"]
    direction LR
    h0a["Piece"] ~~~ h0b["Choice"]
    h1a["Web hosting"] ~~~ h1b["Vercel Hobby, only main deploys"]
    h2a["Database (prod)"] ~~~ h2b["MongoDB Atlas M0: 512 MB, 100 ops/s"]
    h3a["Database (local)"] ~~~ h3b["Docker mongodb-atlas-local, replica set"]
    h4a["Images and AI"] ~~~ h4b["Cloudinary Free: 25 credits / 30 days, strict transformations"]
    h5a["Payments"] ~~~ h5b["Stripe test mode, fake cards"]
    h6a["Rate limits"] ~~~ h6b["Better Auth limiter, counts in MongoDB; per-user limits in our code"]
    h7a["CI"] ~~~ h7b["GitHub Actions, protected main"]
  end
  subgraph app["Application"]
    direction LR
    a0a["Layer"] ~~~ a0b["Choice"]
    a1a["Language"] ~~~ a1b["TypeScript, Node 24 LTS, pnpm"]
    a2a["Repo"] ~~~ a2b["One Next.js app at the root, no monorepo"]
    a3a["Web"] ~~~ a3b["Next.js 16 App Router, server actions"]
    a4a["UI"] ~~~ a4b["Tailwind 4 + shadcn/ui, light and dark"]
    a5a["Forms"] ~~~ a5b["react-hook-form + Zod"]
    a6a["Auth"] ~~~ a6b["Better Auth, email + password, MongoDB adapter"]
    a7a["Data"] ~~~ a7b["Mongoose + InferSchemaType"]
    a8a["Schema rules"] ~~~ a8b["$jsonSchema validators + indexes from pnpm db:setup"]
    a9a["Lint and format"] ~~~ a9b["Biome"]
    a10a["Tests"] ~~~ a10b["Vitest units, Playwright e2e on photomorph_test"]
  end
  hosting ~~~ app
```

## 2. Production architecture

```mermaid
flowchart LR
  user(["Browser"])
  subgraph vercel["Vercel Hobby"]
    next["Next.js app<br/>pages, server actions"]
    authApi["/api/auth/*<br/>Better Auth"]
    hook["/api/webhooks/stripe"]
  end
  atlas[("Atlas M0<br/>users, images, credit_ledger, rate_limits, ...")]
  subgraph cld["Cloudinary"]
    upload["Upload API"]
    cdn["CDN<br/>signed URLs only, originals too"]
    admin["Admin API<br/>usage, delete"]
  end
  stripe["Stripe test mode<br/>hosted checkout"]

  user -- "pages, actions" --> next
  user -- "sign up, sign in" --> authApi
  user -- "signed upload" --> upload
  user -- "images" --> cdn
  user -- "pay with 4242..." --> stripe
  next --> atlas
  authApi -- "users, sessions, rate limits" --> atlas
  next -- "sign, transform, verify" --> cld
  next -- "usage for the 80% stop" --> admin
  next -- "create checkout session" --> stripe
  stripe -- "checkout.session.completed" --> hook
  hook --> atlas
```

## 3. Local development and environments

```mermaid
flowchart TB
  subgraph mac["Local (the Mac)"]
    dev["pnpm dev<br/>localhost:3000"]
    e2e["pnpm test:e2e<br/>own server on :3100"]
    subgraph docker["Docker Compose"]
      mongo[("mongodb-atlas-local<br/>127.0.0.1:27017")]
    end
    dbdev[("photomorph")]
    dbtest[("photomorph_test")]
    envl[".env.local<br/>local keys only"]
  end
  subgraph prod["Prod"]
    vercel["Vercel"]
    atlas[("Atlas M0")]
    envp["Vercel + GitHub secrets"]
  end
  subgraph cloudkeys["Hosted services: separate keys per environment"]
    cl["Cloudinary"]
    st["Stripe test"]
  end
  dev --> dbdev
  e2e --> dbtest
  e2e --> stub["Stand-in for Cloudinary<br/>127.0.0.1:3101, fake keys"]
  mongo --- dbdev
  mongo --- dbtest
  dev -.-> envl
  vercel --> atlas
  vercel -.-> envp
  dev --> cloudkeys
  vercel --> cloudkeys
  mac x--x|"never share data or secrets"| prod
```

## 4. Repo layout

```mermaid
flowchart LR
  root["photomorph_v2/"]
  root --> app["app/<br/>routes, layouts, api"]
  root --> comp["components/<br/>ui/ = shadcn"]
  root --> lib["lib/<br/>auth, db, env, credits, rate limits"]
  root --> models["models/<br/>Mongoose schemas"]
  root --> scripts["scripts/<br/>db-setup + numbered steps, admin CLI"]
  root --> e2e["e2e/<br/>Playwright"]
  root --> docker["compose.yaml<br/>mongodb-atlas-local"]
  root --> docs["docs/<br/>LOCKED, decisions, plans, PROGRESS"]
  root --> gh[".github/workflows/ci.yml"]
```

## 5. Data model (MongoDB collections)

```mermaid
classDiagram
  class users {
    ObjectId _id
    string name
    string email unique
    bool emailVerified
    string image Cloudinary name of the picture
    string username unique
    int credits min 0
    Date createdAt
  }
  class sessions {
    ObjectId userId
    string token unique
    Date expiresAt TTL
  }
  class accounts {
    ObjectId userId
    string providerId
    string password hash
  }
  class images {
    ObjectId ownerId
    string publicId unique
    string format
    int width
    int height
    int bytes
    string title
    string[] tags
    ObjectId[] albumIds
    bool favourite
    string visibility private_unlisted_public
    string shareToken unique
    int likesCount
    int currentVersion
    Version[] versions
    Date createdAt
  }
  class Version {
    int n
    string op
    object params
    string transformation basic edits on its file
    int cost
    Date createdAt
    int parent
    string publicId AI result file
    int width
    int height
    string format
    int bytes
  }
  class albums {
    ObjectId ownerId
    string name unique per owner
    Date createdAt
  }
  class likes {
    ObjectId userId
    ObjectId imageId
    unique userId+imageId
  }
  class recipes {
    ObjectId ownerId
    string name
    Step[] steps
    int totalCost
  }
  class credit_ledger {
    ObjectId userId
    int delta
    string reason signup_purchase_transform_admin
    int balanceAfter
    ObjectId imageId for transform
    int n version for transform
    string op for transform
    string stripeSessionId unique for purchase
    string packId for purchase
    Date createdAt
  }
  class app_state {
    string _id cloudinary_usage_atlas_storage_admin_api
    number value
    Date checkedAt
    Date nextCheckAt
    Date windowStart
    int calls
  }
  class user_rate_limits {
    string _id userId_and_action
    int count
    Date expiresAt TTL
  }
  class rate_limits {
    string key unique ip_and_path
    int count
    number lastRequest
  }
  class schema_versions {
    int version
    string name
    Date appliedAt
  }
  users "1" --> "*" sessions
  users "1" --> "*" accounts
  users "1" --> "*" images : owns
  images *-- "1..*" Version : embedded
  users "1" --> "*" albums
  albums "*" <-- "*" images : albumIds
  users "1" --> "*" likes
  images "1" --> "*" likes
  users "1" --> "*" recipes
  users "1" --> "*" credit_ledger
  users "1" --> "*" user_rate_limits
```

## 6. Request guard chain (every server action and route)

```mermaid
flowchart TB
  req["Request: server action or route handler"] --> sess{"Session?<br/>user id from the session only"}
  sess -- "no" --> r401["Sign in"]
  sess -- "yes" --> rl{"Rate limit in MongoDB<br/>(auth: per IP; costly actions: per user)"}
  rl -- "too many" --> r429["429: try again later"]
  rl -- "ok" --> zod{"Zod: input valid?"}
  zod -- "no" --> r400["Field errors"]
  zod -- "yes" --> own{"Owns the image / album / recipe?"}
  own -- "no" --> r404["404 (don't reveal it exists)"]
  own -- "yes" --> lim{"Limits: size, batch of 10,<br/>Cloudinary under 80%, Atlas space"}
  lim -- "over" --> rstop["Hard stop + banner"]
  lim -- "ok" --> run["Do the work"]
```

## 7. Upload (browser straight to Cloudinary)

```mermaid
sequenceDiagram
  actor U as Browser
  participant A as Next.js server action
  participant C as Cloudinary
  participant D as MongoDB

  U->>A: requestUpload(fileName, size, type)
  A->>A: session, size up to 10 MB, JPG/PNG/WebP/HEIC
  A->>D: per-user and daily limits, Cloudinary under 80%? Atlas space ok?
  A-->>U: signature, timestamp, folder users/userId, public_id
  U->>C: POST file with the signature
  C-->>U: public_id, bytes, format, width, height
  U->>A: completeUpload(public_id)
  A->>C: Admin API: read the asset (never trust the browser's numbers)
  alt right folder, size and format
    A->>D: insert image, private, versions = [original]
    A-->>U: image id
  else wrong
    A->>C: delete the asset
    A-->>U: error
  end
  Note over U,C: URL import: the server calls the Upload API with the URL, Cloudinary fetches it, then the same checks
  Note over U,D: Profile picture: the same steps, but it sets users.image and deletes the old file
```

## 8. AI edit, saved as a file

Decision 0010. The credits (marked Phase 4) aren't built yet.

```mermaid
sequenceDiagram
  actor U as Browser
  participant A as Server action runAiEditAction
  participant D as MongoDB
  participant C as Cloudinary

  U->>A: image id, version, op, params
  A->>D: load image where ownerId = session user
  A->>A: cost and transformation from the server table
  A->>D: hard stop? daily limits left?
  A->>D: Phase 4: enough credits?
  alt refused
    A-->>U: error, nothing sent to Cloudinary
  end
  A->>C: upload(signed URL of the version, transformation) as edit-uuid
  alt slow (pending or timeout)
    loop every 5 seconds, up to 100 in all
      A->>C: is the file there?
    end
  end
  alt failed, too late or breaks the rules
    A->>C: delete the file
    A-->>U: error, no version saved
  else success
    A->>D: images.push(version n+1 with its own file)
    A->>D: Phase 4: same transaction, credits -cost and credit_ledger
    Note over A,C: image gone meanwhile? the file is deleted
    A-->>U: new version, signed preview URL
  end
```

## 9. Stripe test checkout and webhook

```mermaid
sequenceDiagram
  actor U as Browser
  participant A as Server action createCheckout
  participant S as Stripe (test mode)
  participant W as /api/webhooks/stripe
  participant D as MongoDB

  U->>A: createCheckout(packId = "pro")
  A->>A: session, rate limit, price and credits from the server table
  A->>S: checkout.sessions.create(price, metadata userId + packId)
  S-->>A: session url
  A-->>U: redirect to Stripe
  U->>S: pay with test card 4242 4242 4242 4242
  S->>W: checkout.session.completed (signed)
  W->>W: verify the signature on the raw body
  W->>D: transaction: credit_ledger.insert(stripeSessionId) + users inc credits
  alt duplicate stripeSessionId
    D-->>W: duplicate key: already credited, do nothing
  end
  W-->>S: 200
  S-->>U: redirect to /credits?success
```

## 10. Hard stops for free limits

```mermaid
flowchart LR
  subgraph checks["Checked before expensive work"]
    c1["Cloudinary usage<br/>Admin usage API, cached in app_state"]
    c2["Atlas storage<br/>dbStats, cached"]
    c3["Per user<br/>credits, rate limits in MongoDB"]
    c4["Cloudinary Admin API<br/>calls this hour, counted in app_state"]
    c5["Everyone together, per day<br/>150 uploads, 1,000 MB of downloads, 200 basic edits and exports,<br/>1,000 transformations of AI edits, 3 background removals"]
    c6["Background removal add-on<br/>used this month, asked before each removal"]
  end
  c1 -- "80% or more" --> stop1["Stop uploads, URL import, downloads, all edits<br/>banner for everyone"]
  c2 -- "450 MB of 512 MB" --> stop2["Stop new images and edits"]
  c1 -- "no reading for 24 hours" --> stop4["Stop too, until it can be read"]
  c2 -- "no reading for 24 hours" --> stop4
  c3 -- "too low / too fast" --> stop3["Refuse with a clear message"]
  c4 -- "400 of 500: uploads, 480: the rest" --> stop3
  c5 -- "reached" --> stop3
  c6 -- "12 of 15" --> stop3
```

## 11. CI and deploy

```mermaid
flowchart LR
  pr["Pull request"] --> ci["GitHub Actions<br/>lint, typecheck, Vitest,<br/>Playwright on a Mongo service"]
  ci -- "green" --> merge["Merge commit to main<br/>(ruleset: PR + CI required)"]
  merge --> setup["CI job: pnpm db:setup<br/>against Atlas (GitHub secret)"]
  merge --> vercel["Vercel builds and deploys production"]
  vercel --> live["photomorph on vercel.app"]
  pr -. "no preview deploys:<br/>they would need prod secrets" .-> x["skipped"]
```
