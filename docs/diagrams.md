# PhotoMorph v2: architecture diagrams

Locked on 2026-12-13 (see `LOCKED.md`). Viewer page with copy buttons: https://claude.ai/artifact/VjLCZW6yu1zNRzEq7WZCsd (private).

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
    h6a["Bot and abuse protection"] ~~~ h6b["Arcjet Free: 10,000 requests / month, fail-open"]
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
  arcjet["Arcjet<br/>Shield, rate limits, bots"]
  atlas[("Atlas M0<br/>users, images, credit_ledger, ...")]
  subgraph cld["Cloudinary"]
    upload["Upload API"]
    cdn["CDN<br/>signed derived URLs"]
    admin["Admin API<br/>usage, delete"]
  end
  stripe["Stripe test mode<br/>hosted checkout"]

  user -- "pages, actions" --> next
  user -- "sign up, sign in" --> authApi
  user -- "signed upload" --> upload
  user -- "images" --> cdn
  user -- "pay with 4242..." --> stripe
  next -- "protect" --> arcjet
  authApi -- "protect" --> arcjet
  next --> atlas
  authApi --> atlas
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
    aj["Arcjet"]
  end
  dev --> dbdev
  e2e --> dbtest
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
  root --> lib["lib/<br/>auth, db, arcjet, env, credits"]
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
    string image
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
    string transformation
    int cost
    Date createdAt
  }
  class albums {
    ObjectId ownerId
    string name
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
    string stripeSessionId unique sparse
    ObjectId imageId
    int balanceAfter
    Date createdAt
  }
  class app_state {
    string _id cloudinary_usage
    number usedPercent
    Date checkedAt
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
```

## 6. Request guard chain (every server action and route)

```mermaid
flowchart TB
  req["Request: server action or route handler"] --> aj{"Arcjet<br/>(protected routes only)"}
  aj -- "deny" --> r429["429 / 403"]
  aj -- "allow, or Arcjet down (fail-open)" --> sess{"Session?<br/>user id from the session only"}
  sess -- "no" --> r401["Sign in"]
  sess -- "yes" --> zod{"Zod: input valid?"}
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
  participant J as Arcjet
  participant C as Cloudinary
  participant D as MongoDB

  U->>A: requestUploadSignature(fileName, size, type)
  A->>J: protect (per-user rate limit)
  A->>A: session, size up to 10 MB, JPG/PNG/WebP/HEIC
  A->>D: app_state: Cloudinary under 80%? Atlas space ok?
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
```

## 8. AI transform with credits

```mermaid
sequenceDiagram
  actor U as Browser
  participant A as Server action applyTransform
  participant J as Arcjet
  participant D as MongoDB
  participant C as Cloudinary

  U->>A: applyTransform(imageId, op, params)
  A->>J: protect (per-user rate limit)
  A->>D: load image where ownerId = session user
  A->>A: cost from the server table, chain = last version + new step
  A->>D: credits at least cost? Cloudinary under 80%?
  alt not enough credits or hard stop
    A-->>U: error, nothing charged
  end
  A->>A: build the signed derived URL (strict transformations)
  A->>C: GET the derived image
  alt Cloudinary failed
    A-->>U: error, nothing charged
  else success
    A->>D: transaction start
    A->>D: users.updateOne(credits gte cost, inc -cost)
    A->>D: credit_ledger.insert(transform, -cost)
    A->>D: images.push(version n+1)
    A->>D: commit (abort if the balance was spent meanwhile)
    A-->>U: new version, signed URL, new balance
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
  A->>A: session, Arcjet, price and credits from the server table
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
    c3["Per user<br/>credits, Arcjet rate limit"]
  end
  c1 -- "80% or more" --> stop1["Stop uploads, URL import, AI<br/>banner for everyone"]
  c2 -- "near 512 MB" --> stop2["Stop new images"]
  c3 -- "too low / too fast" --> stop3["Refuse with a clear message"]
  aj["Arcjet over 10,000 / month"] --> open["Fail-open: auth still works, Arcjet's limit is never billed"]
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
