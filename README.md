# IMMUNE-Omics 3D cryostorage prototype

The owner confirmed that the coded specimen labels in this prototype are completely synthetic dummy IDs. No participant names, clinical data or live monitoring data are included.

The read-only prototype depicts the V72 freezer and V28 labware assets. The 17 recorded 81-position maps use their supplied dummy labels at the original A1–I9 coordinates: 695 normal plasma positions, 444 activated plasma/QFT positions. Shelf 2 is the recorded location; physical shelf numbering and box order are illustrative proposals. The PAXgene rack shows 16 dummy rack-assigned tubes in the proposed first 16 of 18 compatible small positions. Two compatible holes remain empty; ten unlocated entries are shown separately. The owner assigned the rack to Shelf 2 for this prototype; the exact hole assignments are proposed.

Run locally: npm install; npm run dev. Build: npm run build. This prototype does not change the tracker or Coldwatch. Reference-based exterior and labware geometry are visual models, not engineering drawings.

## Viewer performance
The common labware gallery mounts just one active WebGL viewer. Freezer stock is allocated on demand, redundant redraw requests coalesce per animation frame, bounds are cached, and old detail geometry is released. Fixed high detail and exact models remain unchanged.
