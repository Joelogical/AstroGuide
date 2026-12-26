/**
 * Profile identity and in-flight write rules.
 * chartKeyFromChart must stay in sync with backend/conversation_state.js.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    Object.keys(api).forEach(function (key) {
      root[key] = api[key];
    });
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function identityPart(value) {
    if (value == null) return "";
    const text = String(value).trim();
    if (!text) return "";
    const number = Number(text);
    if (Number.isFinite(number)) return String(number);
    return text;
  }

  function chartKeyFromChart(chart) {
    if (!chart || typeof chart !== "object") return "";
    const birth =
      chart.birthData && typeof chart.birthData === "object" ? chart.birthData : {};
    const location =
      birth.location && typeof birth.location === "object" ? birth.location : {};
    const system =
      String(chart.chartSystem || "modern").toLowerCase() === "traditional"
        ? "traditional"
        : "modern";
    const unknown =
      chart.unknownBirthTime || birth.unknownBirthTime ? "unknown-time" : "known-time";
    return [
      chart.houseSystem === "equal" ? system + ":equal" : system,
      unknown,
      identityPart(birth.date),
      identityPart(birth.time),
      identityPart(location.latitude),
      identityPart(location.longitude),
      identityPart(location.timezone),
    ].join("|");
  }

  function withChartSystem(chart, system) {
    if (!chart || typeof chart !== "object") return null;
    const copy = Object.assign({}, chart);
    const requested = system == null ? copy.chartSystem : system;
    copy.chartSystem =
      String(requested || "modern").toLowerCase() === "traditional"
        ? "traditional"
        : "modern";
    return copy;
  }

  function profileSaveDecision(previousChart, nextChart) {
    const identityChanged =
      chartKeyFromChart(previousChart) !== chartKeyFromChart(nextChart);
    return {
      identityChanged: identityChanged,
      clearHistory: identityChanged,
      clearRoutingState: identityChanged,
      clearPendingFollowUps: identityChanged,
      clearChartSummary: identityChanged,
      preserveRoutingState: !identityChanged,
    };
  }

  /**
   * Apply a profile save to chart identity fields.
   * Name and other non-chart fields stay on the caller.
   * Routing, history, and follow-up chips stay when the chart key is unchanged.
   */
  function applyProfileIdentitySave(profile, previousChart, nextChart, nextSystem) {
    const source = profile && typeof profile === "object" ? profile : {};
    const decision = profileSaveDecision(
      withChartSystem(previousChart, source.chartSystem),
      withChartSystem(nextChart, nextSystem),
    );
    const next = Object.assign({}, source);
    next.chartSystem =
      String(nextSystem || "modern").toLowerCase() === "traditional"
        ? "traditional"
        : "modern";
    next.birthChartData = nextChart;
    if (decision.identityChanged) {
      next.conversationHistory = [];
      next.routingState = null;
      next.pendingFollowUps = [];
      next.chartSummary = null;
    }
    return { profile: next, decision: decision };
  }

  function inFlightWriteTarget(request) {
    const profileExists = !!(request && request.profileExists);
    const generationOk =
      !!request && request.currentGeneration === request.generation;
    const requestKey =
      request && request.requestChartKey ? String(request.requestChartKey) : "";
    const profileKey =
      request && request.profileChartKey ? String(request.profileChartKey) : "";
    const chartOk = !requestKey || requestKey === profileKey;
    const write = profileExists && generationOk && chartOk;
    const render =
      write && !!request && request.activeProfileId === request.profileId;
    return { write: write, render: render };
  }

  function clearedConversationPatch() {
    return {
      conversationHistory: [],
      routingState: null,
      pendingFollowUps: [],
    };
  }

  /**
   * Compare the stored active id, not the profile list fallback.
   * A newly inserted profile must still be applied when nothing was active,
   * and Add & switch must not treat a pre-assigned id as already rendered.
   */
  function profileSwitchShouldApply(activeProfileId, requestedProfileId) {
    if (requestedProfileId == null || requestedProfileId === "") return false;
    const current = activeProfileId == null ? "" : String(activeProfileId);
    return current !== String(requestedProfileId);
  }

  function chatTurnStillVisible(view) {
    if (!view || typeof view !== "object") return false;
    if (view.activeProfileId !== view.requestProfileId) return false;
    if (view.currentGeneration !== view.generation) return false;
    if (view.epoch !== view.epochAtSend) return false;
    return true;
  }

  function chatPaintPlan(target, view) {
    const write = !!(target && target.write);
    const onScreen = write && chatTurnStillVisible(view);
    const sameProfile = !!(target && target.render);
    return {
      write: write,
      revealText: sameProfile && onScreen,
      storeChips: write,
      showChips: sameProfile && onScreen,
      showStored: sameProfile && !onScreen,
    };
  }

  /**
   * Re-read the render target after each await. A decision captured before
   * reply text or the chip delay must not paint a profile the user has left,
   * or a profile whose chart or conversation was cleared.
   */
  async function deliverChatTurn(ctx) {
    if (
      !ctx ||
      typeof ctx.readTarget !== "function" ||
      typeof ctx.view !== "function"
    ) {
      return { revealed: false, chips: "dropped" };
    }
    if (ctx.pause) await ctx.pause();
    let revealed = false;
    let plan = chatPaintPlan(ctx.readTarget(), ctx.view());
    if (plan.revealText) {
      revealed = true;
      if (ctx.revealText) await ctx.revealText();
      plan = chatPaintPlan(ctx.readTarget(), ctx.view());
    }
    if (!plan.write) return { revealed: revealed, chips: "dropped" };
    if (ctx.storeChips) ctx.storeChips();
    if (plan.showChips && ctx.hasChips !== false && ctx.scheduleChipReveal) {
      ctx.scheduleChipReveal(function () {
        const latest = chatPaintPlan(ctx.readTarget(), ctx.view());
        if (latest.showChips && ctx.showChips) ctx.showChips();
      });
      return { revealed: revealed, chips: "scheduled" };
    }
    if (plan.showStored && ctx.showStored) ctx.showStored();
    return { revealed: revealed, chips: "stored" };
  }

  return {
    chartKeyFromChart: chartKeyFromChart,
    withChartSystem: withChartSystem,
    profileSaveDecision: profileSaveDecision,
    applyProfileIdentitySave: applyProfileIdentitySave,
    inFlightWriteTarget: inFlightWriteTarget,
    clearedConversationPatch: clearedConversationPatch,
    profileSwitchShouldApply: profileSwitchShouldApply,
    chatTurnStillVisible: chatTurnStillVisible,
    chatPaintPlan: chatPaintPlan,
    deliverChatTurn: deliverChatTurn,
  };
});
