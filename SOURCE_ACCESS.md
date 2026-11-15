# Source for Docmost Suggesting 0.96.0

This repository contains the modified AGPL core source, the AGPL license,
Docker build files, and test deployment notes. It excludes the three unchanged
directories that Docmost identifies as Enterprise-licensed in its README:

- `apps/server/src/ee`
- `apps/client/src/ee`
- `packages/ee`

To reconstruct the build tree, obtain the official Docmost `v0.96.0` source
from <https://github.com/docmost/docmost/tree/v0.96.0>, subject to its separate
licenses, then overlay this public checkout at the repository root:

```sh
git clone --branch v0.96.0 --depth 1 https://github.com/docmost/docmost.git ../docmost-v096
git archive --format=tar HEAD | tar -xf - -C ../docmost-v096
docker build -t docmost-suggesting:0.96.0-mvp ../docmost-v096
```

Run `git archive` from this public checkout. The commands overlay the modified
core files onto the official release tree. The upstream Enterprise files remain
under their own license. The public repository contains no local `.env`,
production credentials, or Docker image archive. The deployed image is pinned
to this source version, not to the moving `latest` tag.
