/**
 * The declarative chart vocabulary shared by the `viz_chart` tool (host) and
 * the conversation-node renderer (client). A spec is plain JSON: it crosses
 * the tool boundary, persists in the session log as `viz/render`, and is
 * re-rendered verbatim on replay, so it must stay self-contained — no
 * functions, no references to live state.
 *
 * The spec is a discriminated union on `kind`. Evolution is additive only:
 * new kinds and new optional fields keep every previously logged event
 * replayable.
 */
export {};
//# sourceMappingURL=spec.js.map