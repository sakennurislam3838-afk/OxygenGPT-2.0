# OXYGEN UNI feature tiers

The canonical planned feature access matrix lives in `config/feature-tiers.json`.

| Version | Planned monthly price | Added capabilities |
|---|---:|---|
| UNI K | Free | Basic chat, task solving/explanations, drawings and schematics, image generation, translation |
| UNI V | 1,790 ₸ | Everything in K, plus programming help, code generation/review, document analysis |
| UNI Z | 2,290 ₸ | Everything in V, plus video-editing guidance, effects/transitions analysis, color-grading guidance |
| UNI Y | 4,990 ₸ | Everything in Z, plus advanced file/project workflows and highest available limits |

Each tier inherits the previous tier. New model versions should add useful capabilities rather than remove existing ones.

## Release and safety status

These are product plans, not claims that the capabilities are already working. The current application is an early prototype: payment processing, account subscriptions, server-side entitlement enforcement, image generation, and dedicated programming/video tools are not yet integrated. UNI K's current math engine is limited and is not a complete homework solver or drawing engine.

Before launch, implement authorization on the server for every paid capability. A disabled or hidden button in the browser is not security. Keep developer access in a separate authenticated server-side role. Do not enable payments until subscription terms, privacy, refunds, and age-appropriate parental consent have been reviewed.
