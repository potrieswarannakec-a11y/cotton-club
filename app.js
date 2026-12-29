/* MothersTextiles — Cotton Club | Production Client (Zero Fake Data, Atomic Supabase RPCs) */

const sb = window.mtSupabase;
const MEMBERS_PER_PAGE = 15;

/* =========================================
   Security & Formatting Utilities
   ========================================= */
function escapeHTML(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const formatINR = (num) => "₹" + Math.round(Number(num) || 0).toLocaleString("en-IN");

function formatShortDate(iso) {
  try {
    return new Date(iso).toLocaleDateString("en-IN", { month: "short", day: "numeric" });
  } catch {
    return "—";
  }
}

async function withBusyButton(formOrBtn, asyncFn) {
  const btn = formOrBtn?.tagName === "FORM"
    ? formOrBtn.querySelector('button[type="submit"]')
    : formOrBtn;
  const origText = btn ? btn.textContent : "";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Processing...";
  }
  try {
    return await asyncFn();
  } catch (err) {
    console.error(err);
    showToast(err?.message || "Unexpected error. Please try again.");
    return undefined;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = origText;
    }
  }
}

/* =========================================
   In-Memory State (Synced Live from Supabase)
   ========================================= */
const state = {
  user: null,
  isAdmin: false,
  currentMember: null,
  limit: 10000,
  mode: "total",
  defaultRate: 0,
  refBonus: 500,
  l2Bonus: 200,
  announcement: "",
  selectedTreeRootId: "",
  memberSearch: "",
  auditSearch: "",
  memberPage: 1,
  members: [],
  salesLog: [],
  ledger: [],
  admins: [],
  isRefreshing: false,
  refreshQueued: false,
  skipAuthEvent: false,
};

function isAdminSession() {
  return Boolean(state.user && state.isAdmin);
}

/* =========================================
   Splash Video Loading Animation Controller
   ========================================= */
const splashScreen = document.getElementById("splash-screen");
const splashVideo = document.getElementById("splash-video");
const splashProgress = document.getElementById("splash-progress-bar");
const skipSplashBtn = document.getElementById("skip-splash-btn");

let splashDismissed = false;
let splashFallbackTimer = null;

function dismissSplash() {
  if (splashDismissed) return;
  splashDismissed = true;
  clearTimeout(splashFallbackTimer);
  if (splashProgress) splashProgress.style.width = "100%";
  if (splashScreen) splashScreen.classList.add("fade-out");
  document.body.classList.remove("loading-active");
  if (splashVideo) {
    setTimeout(() => splashVideo.pause(), 550);
  }
}

if (splashVideo) {
  splashVideo.addEventListener("timeupdate", () => {
    if (splashVideo.duration && isFinite(splashVideo.duration)) {
      const pct = Math.min(100, (splashVideo.currentTime / splashVideo.duration) * 100);
      if (splashProgress) splashProgress.style.width = pct.toFixed(1) + "%";
    }
  });
  splashVideo.addEventListener("ended", dismissSplash);
  splashVideo.addEventListener("error", () => {
    splashFallbackTimer = setTimeout(dismissSplash, 1200);
  });
}

if (skipSplashBtn) skipSplashBtn.addEventListener("click", dismissSplash);
splashFallbackTimer = setTimeout(dismissSplash, 8000);

/* =========================================
   Toast Utility
   ========================================= */
const toastEl = document.getElementById("toast");
let toastTimer = null;

function showToast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 3600);
}

/* =========================================
   Mobile Navigation Toggle
   ========================================= */
const mobileMenuBtn = document.getElementById("mobile-menu-btn");
const mobileNav = document.getElementById("mobile-nav");
if (mobileMenuBtn && mobileNav) {
  mobileMenuBtn.addEventListener("click", () => {
    const isHidden = mobileNav.hidden;
    mobileNav.hidden = !isHidden;
    mobileMenuBtn.setAttribute("aria-expanded", String(isHidden));
  });
  mobileNav.querySelectorAll("a, button").forEach((el) => {
    el.addEventListener("click", () => {
      mobileNav.hidden = true;
      mobileMenuBtn.setAttribute("aria-expanded", "false");
    });
  });
}

/* =========================================
   Supabase Data Loading Functions
   ========================================= */
async function loadGlobalSettings() {
  if (!sb) return;
  const { data, error } = await sb.from("settings").select("*").eq("id", 1).maybeSingle();
  if (error) {
    console.warn("Settings fetch warning:", error.message);
    return;
  }
  if (data) {
    state.limit = Number(data.limit_amount) || 10000;
    state.mode = data.calc_mode || "total";
    state.defaultRate = Number(data.default_rate) || 0;
    state.refBonus = Number(data.ref_bonus) || 500;
    state.l2Bonus = Number(data.l2_bonus) || 200;
    state.announcement = data.announcement || "";
  }
}

async function refreshSessionAndData() {
  if (!sb) {
    showToast("Database client unavailable. Please refresh the page.");
    return;
  }
  if (state.isRefreshing) {
    state.refreshQueued = true;
    return;
  }
  state.isRefreshing = true;

  try {
    await loadGlobalSettings();

    const { data: sessionData, error: sessionErr } = await sb.auth.getSession();
    if (sessionErr) throw sessionErr;

    state.user = sessionData?.session?.user || null;
    state.isAdmin = false;
    state.currentMember = null;
    state.members = [];
    state.salesLog = [];
    state.ledger = [];
    state.admins = [];

    if (state.user) {
      const { data: adminFlag, error: adminErr } = await sb.rpc("check_is_admin");
      if (adminErr) console.warn("Admin check warning:", adminErr.message);
      state.isAdmin = Boolean(adminFlag);

      if (state.isAdmin) {
        const [
          { data: memberRows, error: mErr },
          { data: salesRows, error: sErr },
          { data: ledgerRows },
          { data: adminRows },
        ] = await Promise.all([
          sb
            .from("members")
            .select("id, user_id, name, email, phone, city, sponsor_id, volume, assigned_rate, custom_limit, bonus_earned, payout_status, status, created_at")
            .order("created_at", { ascending: false }),
          sb
            .from("sales_log")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(150),
          sb
            .from("ledger")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(50),
          sb
            .from("admin_directory")
            .select("*")
            .order("created_at", { ascending: true }),
        ]);

        if (mErr) showToast("Could not load members: " + mErr.message);
        if (sErr) console.warn("Sales log warning:", sErr.message);

        state.members = (memberRows || []).map((m) => ({
          ...m,
          volume: Number(m.volume) || 0,
          assigned_rate: Number(m.assigned_rate) || 0,
          custom_limit: m.custom_limit !== null && m.custom_limit !== undefined ? Number(m.custom_limit) : null,
          bonus_earned: Number(m.bonus_earned) || 0,
        }));
        state.salesLog = Array.isArray(salesRows) ? salesRows : [];
        state.ledger = Array.isArray(ledgerRows) ? ledgerRows : [];
        state.admins = Array.isArray(adminRows) ? adminRows : [];
        state.currentMember = state.members.find((m) => m.user_id === state.user.id) || null;
      } else {
        // Member view: safely load downline tree (no downline emails/phones exposed) + own ledger
        const [{ data: downlineRows, error: dErr }, { data: ledgerRows, error: lErr }] = await Promise.all([
          sb.rpc("get_my_downline"),
          sb.from("ledger").select("*").order("created_at", { ascending: false }).limit(50),
        ]);

        if (dErr) console.warn("Downline load warning:", dErr.message);
        if (lErr) console.warn("Ledger load warning:", lErr.message);

        state.members = (downlineRows || []).map((m) => ({
          ...m,
          volume: Number(m.volume) || 0,
          assigned_rate: Number(m.assigned_rate) || 0,
          custom_limit: m.custom_limit !== null && m.custom_limit !== undefined ? Number(m.custom_limit) : null,
          bonus_earned: Number(m.bonus_earned) || 0,
        }));
        state.ledger = Array.isArray(ledgerRows) ? ledgerRows : [];

        // Match own member row securely; auto-create if user was created before trigger existed
        let { data: ownRow } = await sb
          .from("members")
          .select("id, user_id, name, email, phone, city, sponsor_id, volume, assigned_rate, custom_limit, bonus_earned, payout_status, status, created_at")
          .eq("user_id", state.user.id)
          .maybeSingle();

        if (!ownRow && state.user.email) {
          const meta = state.user.user_metadata || {};
          const fallbackName = (meta.name || state.user.email.split("@")[0] || "Member").trim();
          const newId = generateMemberId(fallbackName);
          const { data: createdRow, error: createErr } = await sb
            .from("members")
            .insert({
              id: newId,
              user_id: state.user.id,
              name: fallbackName,
              email: state.user.email.toLowerCase(),
              phone: meta.phone || "",
              city: meta.city || "",
              sponsor_id: null,
              volume: 0,
              assigned_rate: 0,
              bonus_earned: 0,
              payout_status: "Pending",
            })
            .select("id, user_id, name, email, phone, city, sponsor_id, volume, assigned_rate, custom_limit, bonus_earned, payout_status, status, created_at")
            .maybeSingle();
          if (!createErr && createdRow) {
            ownRow = createdRow;
          }
        }

        if (ownRow) {
          state.currentMember = {
            ...ownRow,
            volume: Number(ownRow.volume) || 0,
            assigned_rate: Number(ownRow.assigned_rate) || 0,
            custom_limit: ownRow.custom_limit !== null && ownRow.custom_limit !== undefined ? Number(ownRow.custom_limit) : null,
            bonus_earned: Number(ownRow.bonus_earned) || 0,
          };
          if (!state.members.some((m) => m.id === state.currentMember.id)) {
            state.members.unshift(state.currentMember);
          }
        }
      }
    }
  } catch (err) {
    console.error("Refresh failed:", err);
    showToast("Connection issue loading data. Please try refreshing.");
  } finally {
    state.isRefreshing = false;
    if (state.refreshQueued) {
      state.refreshQueued = false;
      refreshSessionAndData();
      return;
    }
  }

  applyAuthUI();
  updateCalculator();
  renderDashboard();
  renderAdminPanel();
}

/* =========================================
   Interactive Commission Calculator (Locked to Admin Rules)
   ========================================= */
const calcVolume = document.getElementById("calc-volume");
const calcVolumeVal = document.getElementById("calc-volume-val");
const calcLimit = document.getElementById("calc-limit");
const calcMode = document.getElementById("calc-mode");
const calcRate = document.getElementById("calc-rate");
const calcRefBonus = document.getElementById("calc-ref-bonus");
const calcReferrals = document.getElementById("calc-referrals");
const calcReferralsVal = document.getElementById("calc-referrals-val");
const calcL2Count = document.getElementById("calc-l2-count");
const calcL2Override = document.getElementById("calc-l2-override");

function updateCalculator() {
  if (!calcVolume) return;
  const volume = Number(calcVolume.value) || 0;
  const referrals = Number(calcReferrals.value) || 0;
  const l2Count = Number(calcL2Count.value) || 0;

  const limit = getEffectiveLimit(state.currentMember);
  const mode = state.mode || "total";
  const rate = state.currentMember ? Number(state.currentMember.assigned_rate) || 0 : Number(state.defaultRate) || 0;
  const refBonus = Number(state.refBonus) || 0;
  const l2Bonus = Number(state.l2Bonus) || 0;

  calcLimit.value = limit;
  calcMode.value = mode;
  calcRate.value = rate;
  calcRefBonus.value = refBonus;
  calcL2Override.value = l2Bonus;

  calcVolumeVal.textContent = formatINR(volume);
  calcReferralsVal.textContent = `${referrals} ${referrals === 1 ? "person" : "people"}`;

  const limitCrossed = volume >= limit;
  const eligibleVolume = limitCrossed
    ? mode === "excess"
      ? Math.max(0, volume - limit)
      : volume
    : 0;

  const salesComm = (eligibleVolume * rate) / 100;
  const refComm = referrals * refBonus;
  const l2Comm = l2Count * l2Bonus;
  const total = salesComm + refComm + l2Comm;

  const badge = document.getElementById("calc-status-badge");
  const tierName = document.getElementById("calc-tier-name");
  const progText = document.getElementById("calc-progress-text");
  const progFill = document.getElementById("calc-progress-fill");

  tierName.textContent = state.currentMember ? "Your Admin Rate" : "Admin Rules";
  if (limitCrossed) {
    badge.className = "status-badge unlocked";
    badge.textContent = "Limit Crossed! Commission Unlocked";
  } else {
    badge.className = "status-badge locked";
    badge.textContent = `${formatINR(limit - volume)} more to unlock sales comm.`;
  }

  const pct = limit > 0 ? Math.min(100, (volume / limit) * 100) : 100;
  const rawPct = limit > 0 ? Math.round((volume / limit) * 100) : 100;
  progFill.style.width = `${pct}%`;
  progText.textContent = `${rawPct}% of ${formatINR(limit)}`;

  document.getElementById("calc-total-earnings").textContent = formatINR(total);
  document.getElementById("calc-formula-summary").textContent =
    `${formatINR(salesComm)} sales + ${formatINR(refComm)} direct referrals + ${formatINR(l2Comm)} team bonus`;
  document.getElementById("bd-eligible-vol").textContent = formatINR(eligibleVolume);
  document.getElementById("bd-rate").textContent = `${rate}%`;
  document.getElementById("bd-sales-comm").textContent = formatINR(salesComm);
  document.getElementById("bd-ref-count").textContent = referrals;
  document.getElementById("bd-ref-rate").textContent = formatINR(refBonus);
  document.getElementById("bd-ref-comm").textContent = formatINR(refComm);
  document.getElementById("bd-l2-count").textContent = l2Count;
  document.getElementById("bd-l2-rate").textContent = formatINR(l2Bonus);
  document.getElementById("bd-l2-comm").textContent = formatINR(l2Comm);
}

[calcVolume, calcReferrals, calcL2Count].forEach((el) => {
  if (el) el.addEventListener("input", updateCalculator);
});

const resetCalcBtn = document.getElementById("reset-calc-btn");
if (resetCalcBtn) {
  resetCalcBtn.addEventListener("click", () => {
    calcVolume.value = state.limit;
    calcReferrals.value = 0;
    calcL2Count.value = 0;
    updateCalculator();
    showToast("Calculator reset to official Admin rules.");
  });
}

/* =========================================
   Recursive Multi-Level Tree & Commission Math
   ========================================= */
function getDirectChildren(parentId) {
  return state.members.filter((m) => m.sponsor_id === parentId);
}

function getL2Children(parentId) {
  const l1Ids = new Set(getDirectChildren(parentId).map((m) => m.id));
  return state.members.filter((m) => m.sponsor_id && l1Ids.has(m.sponsor_id));
}

function wouldCreateCycle(memberId, newSponsorId) {
  if (!newSponsorId) return false;
  if (memberId === newSponsorId) return true;
  let current = state.members.find((m) => m.id === newSponsorId);
  const visited = new Set([memberId]);
  while (current) {
    if (visited.has(current.id)) return true;
    visited.add(current.id);
    current = current.sponsor_id ? state.members.find((m) => m.id === current.sponsor_id) : null;
  }
  return false;
}

function renderRecursiveBranch(node, depth, seen) {
  if (!node || depth > 5 || seen.has(node.id)) return "";
  seen.add(node.id);

  const levelClass = depth === 0 ? "root" : depth === 1 ? "l1" : "l2";
  const roleLabel = depth === 0 ? "Sponsor Root" : `Level ${depth}`;
  const children = getDirectChildren(node.id).filter((c) => !seen.has(c.id));

  const nodeHtml = `
    <div class="tree-node ${levelClass}">
      <span class="tree-role">${roleLabel}</span>
      <div class="tree-name">${escapeHTML(node.name)}</div>
      <div class="tree-sub">${escapeHTML(node.id)} &bull; ${escapeHTML(node.city || "—")}</div>
      <div class="tree-stats">${formatINR(node.volume)} &bull; ${Number(node.assigned_rate)}% (Admin)</div>
    </div>`;

  let childrenHtml = "";
  if (children.length > 0 && depth < 5) {
    childrenHtml = `
      <div class="tree-stem"></div>
      <div class="tree-children ${children.length === 1 ? "single" : ""}">
        ${children
          .map((child) => `<div class="tree-branch">${renderRecursiveBranch(child, depth + 1, seen)}</div>`)
          .join("")}
      </div>`;
  } else if (depth === 0) {
    childrenHtml = `<p class="muted" style="margin-top:0.85rem;font-size:0.82rem;">No direct connections linked under this member yet.</p>`;
  }

  return nodeHtml + childrenHtml;
}

function buildHierarchyTreeHTML(rootMember) {
  if (!rootMember) {
    return `<p class="muted" style="text-align:center;">No members connected yet. Add members or link sponsors to build the connection tree.</p>`;
  }
  return `<div class="tree-chart">${renderRecursiveBranch(rootMember, 0, new Set())}</div>`;
}

function getEffectiveLimit(member) {
  if (member && member.custom_limit !== null && member.custom_limit !== undefined) {
    return Math.max(0, Number(member.custom_limit) || 0);
  }
  return Math.max(0, Number(state.limit) || 0);
}

function calcSalesCommission(member) {
  if (!member) return 0;
  const vol = Number(member.volume) || 0;
  const rate = Number(member.assigned_rate) || 0;
  const effectiveLimit = getEffectiveLimit(member);
  const crossed = vol >= effectiveLimit;
  const eligible = crossed
    ? state.mode === "excess"
      ? Math.max(0, vol - effectiveLimit)
      : vol
    : 0;
  return (eligible * rate) / 100;
}

function calcMemberCommission(member) {
  if (!member) return 0;
  return calcSalesCommission(member) + (Number(member.bonus_earned) || 0);
}

/* =========================================
   Member Dashboard Rendering
   ========================================= */
function renderDashboard() {
  const activeMember = state.currentMember;
  const annBox = document.getElementById("member-announcement");
  const suspBox = document.getElementById("member-suspended-banner");

  if (annBox) {
    if (state.announcement && state.announcement.trim()) {
      annBox.innerHTML = `<strong>Club Announcement:</strong> ${escapeHTML(state.announcement)}`;
      annBox.hidden = false;
    } else {
      annBox.hidden = true;
    }
  }

  if (suspBox) {
    suspBox.hidden = !(activeMember && activeMember.status === "Suspended");
  }

  if (!activeMember) {
    document.getElementById("dash-avatar").textContent = "MT";
    document.getElementById("dash-member-name").textContent = state.user ? (state.isAdmin ? "Admin Account" : "Member Profile") : "Member Portal";
    document.getElementById("dash-member-id").textContent = state.user ? state.user.email : "Sign in to view";
    document.getElementById("dash-tier-badge").textContent = state.isAdmin ? "Administrator" : "Guest";
    document.getElementById("kpi-volume").textContent = "₹0";
    document.getElementById("kpi-limit-note").textContent = "Verified sales appear here";
    document.getElementById("kpi-referrals").textContent = "0";
    document.getElementById("kpi-ref-foot").textContent = "0 Level 2 team members";
    document.getElementById("kpi-rate").textContent = "0%";
    document.getElementById("kpi-sales-amt").textContent = "Assigned by Admin";
    document.getElementById("kpi-total").textContent = "₹0";
    document.getElementById("share-code-text").textContent = "SIGN-IN-REQUIRED";
    document.getElementById("share-link-text").textContent = "Sign in to get your invite link";
    document.getElementById("promo-msg").value = "Sign in or join MothersTextiles Cotton Club to get your personal referral code.";
    document.getElementById("ledger-tbody").innerHTML =
      `<tr><td colspan="5" class="muted" style="text-align:center;">${state.isAdmin ? "Use the Admin Control Panel below to manage all members and sales." : "Please sign in as a Member to view your verified sales ledger."}</td></tr>`;
    document.getElementById("network-tree").innerHTML =
      `<p class="muted" style="text-align:center;">${state.isAdmin ? "Open Admin Control Panel → Connection Map to view the full tree." : "Sign in as a Member to view your referral tree."}</p>`;
    return;
  }

  const effectiveLimit = getEffectiveLimit(activeMember);
  const limitCrossed = activeMember.volume >= effectiveLimit;
  const activeRate = Number(activeMember.assigned_rate) || 0;
  const l1Members = getDirectChildren(activeMember.id);
  const l2Members = getL2Children(activeMember.id);
  const salesComm = calcSalesCommission(activeMember);
  const totalComm = calcMemberCommission(activeMember);

  const initials = activeMember.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

  document.getElementById("dash-avatar").textContent = initials || "MT";
  document.getElementById("dash-member-name").textContent = activeMember.name;
  document.getElementById("dash-member-id").textContent = activeMember.id;
  document.getElementById("dash-tier-badge").textContent =
    activeMember.status === "Suspended"
      ? "Suspended"
      : limitCrossed
        ? "Active • Limit Crossed"
        : "Member • Below Limit";

  document.getElementById("kpi-volume").textContent = formatINR(activeMember.volume);
  document.getElementById("kpi-limit-note").textContent = limitCrossed
    ? `Crossed ${formatINR(effectiveLimit)} limit`
    : `${formatINR(effectiveLimit - activeMember.volume)} to unlock (${formatINR(effectiveLimit)})`;
  document.getElementById("kpi-referrals").textContent = l1Members.length;
  document.getElementById("kpi-ref-foot").textContent = `${l2Members.length} Level 2 team members`;
  document.getElementById("kpi-rate").textContent = `${activeRate}%`;
  document.getElementById("kpi-sales-amt").textContent = `${formatINR(salesComm)} sales + ${formatINR(activeMember.bonus_earned)} bonus`;
  document.getElementById("kpi-total").textContent = formatINR(totalComm);

  const baseUrl = window.location.origin + window.location.pathname;
  document.getElementById("share-code-text").textContent = activeMember.id;
  document.getElementById("share-link-text").textContent = `${baseUrl}?ref=${encodeURIComponent(activeMember.id)}`;
  document.getElementById("promo-msg").value =
    `Switch to pure, breathable cotton with MothersTextiles! Join the Cotton Club using my referral code ${activeMember.id}: ${baseUrl}?ref=${encodeURIComponent(activeMember.id)}`;

  const tbody = document.getElementById("ledger-tbody");
  const memberLedger = state.ledger.filter((r) => r.member_id === activeMember.id);
  tbody.innerHTML = memberLedger.length
    ? memberLedger
        .slice(0, 30)
        .map((row) => {
          const amt = Number(row.amount) || 0;
          const amtLabel = amt < 0 ? `-${formatINR(Math.abs(amt))}` : `+${formatINR(amt)}`;
          return `
          <tr>
            <td>${escapeHTML(formatShortDate(row.created_at))}</td>
            <td>${escapeHTML(row.activity)}</td>
            <td><span class="cat-badge ${escapeHTML(row.cls)}">${escapeHTML(row.category)}</span></td>
            <td>${escapeHTML(row.base_label)}</td>
            <td class="text-right"><strong>${amtLabel}</strong></td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="5" class="muted" style="text-align:center;">No verified sales recorded yet. Only MothersTextiles Admin can add sales data.</td></tr>`;

  document.getElementById("network-tree").innerHTML = buildHierarchyTreeHTML(activeMember);
}

/* =========================================
   Tabs (Member & Admin)
   ========================================= */
document.querySelectorAll(".tab-btn:not(.admin-tab-btn)").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    document.querySelectorAll(".tab-btn:not(.admin-tab-btn)").forEach((b) => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-selected", String(b === btn));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.hidden = panel.id !== `tab-${target}`;
      panel.classList.toggle("active", panel.id === `tab-${target}`);
    });
  });
});

document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!isAdminSession()) return;
    const target = btn.dataset.adminTab;
    document.querySelectorAll(".admin-tab-btn").forEach((b) => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-selected", String(b === btn));
    });
    document.querySelectorAll(".admin-tab-panel").forEach((panel) => {
      panel.hidden = panel.id !== `admin-tab-${target}`;
      panel.classList.toggle("active", panel.id === `admin-tab-${target}`);
    });
  });
});

/* =========================================
   Clipboard Helpers
   ========================================= */
document.querySelectorAll("[data-copy-target]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const el = document.getElementById(btn.dataset.copyTarget);
    if (!el) return;
    const text = el.value !== undefined ? el.value : el.textContent;
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied to clipboard!");
    } catch {
      showToast("Unable to copy automatically — please copy manually.");
    }
  });
});

/* =========================================
   Join Modal (Real Supabase Auth Sign Up + Auto-Referral)
   ========================================= */
const joinModal = document.getElementById("join-modal");
const openJoinModal = () => {
  joinModal.hidden = false;
  document.getElementById("join-name").focus();
};
const closeJoinModal = () => {
  joinModal.hidden = true;
};

["open-join-btn", "hero-join-btn", "mobile-join-btn"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("click", openJoinModal);
});

document.getElementById("close-join-modal").addEventListener("click", closeJoinModal);
joinModal.addEventListener("click", (e) => {
  if (e.target === joinModal) closeJoinModal();
});

// Capture ?ref=MT-... from URL invite link
(() => {
  try {
    const params = new URLSearchParams(window.location.search);
    const refCode = params.get("ref");
    const sponsorInput = document.getElementById("join-sponsor");
    if (refCode && sponsorInput) {
      sponsorInput.value = refCode.trim().toUpperCase();
    }
  } catch {
    // ignore URL parsing errors
  }
})();

function generateMemberId(name) {
  const shortTag = name.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase() || "COT";
  return `MT-${shortTag}-${Math.floor(100 + Math.random() * 900)}`;
}

document.getElementById("join-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!sb) return;

  withBusyButton(e.target, async () => {
    const name = document.getElementById("join-name").value.trim();
    const phone = document.getElementById("join-phone").value.trim();
    const city = document.getElementById("join-city").value.trim();
    const email = document.getElementById("join-email").value.trim().toLowerCase();
    const password = document.getElementById("join-password").value;
    const sponsorCode = document.getElementById("join-sponsor").value.trim().toUpperCase();

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      showToast("Password must be at least 8 characters and include both letters and numbers.");
      return;
    }

    const { data: authData, error: authErr } = await sb.auth.signUp({
      email,
      password,
      options: {
        data: { name, phone, city, sponsor_id: sponsorCode },
        emailRedirectTo: window.location.origin + window.location.pathname,
      },
    });

    if (authErr) {
      showToast(authErr.message || "Could not create account.");
      return;
    }

    // Supabase returns user.identities = [] when email is ALREADY registered (no new email sent)
    if (authData?.user && Array.isArray(authData.user.identities) && authData.user.identities.length === 0) {
      closeJoinModal();
      openLoginModal("user");
      document.getElementById("user-login-id").value = email;
      userLoginError.textContent = "This email is already registered. Please sign in or click Forgot password.";
      userLoginError.hidden = false;
      showToast("Account already exists — please sign in.");
      return;
    }

    e.target.reset();
    closeJoinModal();

    if (authData.session && authData.user) {
      await refreshSessionAndData();
      showToast(`Welcome to Cotton Club, ${name}!`);
      document.getElementById("dashboard").scrollIntoView({ behavior: "smooth" });
    } else {
      showToast("Account created! Please check your inbox (and Spam) for the verification link.");
    }
  });
});

/* =========================================
   Login Modal (Real Supabase Auth Sign In)
   ========================================= */
const loginModal = document.getElementById("login-modal");
const authTabUser = document.getElementById("auth-tab-user");
const authTabAdmin = document.getElementById("auth-tab-admin");
const userLoginForm = document.getElementById("user-login-form");
const adminLoginForm = document.getElementById("admin-login-form");
const userLoginError = document.getElementById("user-login-error");
const adminLoginError = document.getElementById("admin-login-error");

function switchAuthTab(role) {
  const isAdmin = role === "admin";
  authTabUser.classList.toggle("active", !isAdmin);
  authTabUser.setAttribute("aria-selected", String(!isAdmin));
  authTabAdmin.classList.toggle("active", isAdmin);
  authTabAdmin.setAttribute("aria-selected", String(isAdmin));
  userLoginForm.hidden = isAdmin;
  adminLoginForm.hidden = !isAdmin;
  userLoginError.hidden = true;
  adminLoginError.hidden = true;
}

function openLoginModal(role = "user") {
  switchAuthTab(role);
  loginModal.hidden = false;
  if (role === "admin") {
    document.getElementById("admin-login-email").focus();
  } else {
    document.getElementById("user-login-id").focus();
  }
}

function closeLoginModal() {
  loginModal.hidden = true;
}

authTabUser.addEventListener("click", () => switchAuthTab("user"));
authTabAdmin.addEventListener("click", () => switchAuthTab("admin"));

["open-user-login-btn", "mobile-user-login-btn", "banner-user-login-btn"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("click", () => openLoginModal("user"));
});

["open-admin-login-btn", "mobile-admin-login-btn", "banner-admin-login-btn"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("click", () => openLoginModal("admin"));
});

document.getElementById("close-login-modal").addEventListener("click", closeLoginModal);
loginModal.addEventListener("click", (e) => {
  if (e.target === loginModal) closeLoginModal();
});

document.getElementById("switch-to-join-btn").addEventListener("click", () => {
  closeLoginModal();
  openJoinModal();
});

document.getElementById("forgot-password-btn").addEventListener("click", () => {
  if (!sb) return;
  const email = document.getElementById("user-login-id").value.trim().toLowerCase();
  if (!email) {
    userLoginError.textContent = "Enter your registered Member Email above first, then click Forgot password.";
    userLoginError.hidden = false;
    document.getElementById("user-login-id").focus();
    return;
  }

  withBusyButton(document.getElementById("forgot-password-btn"), async () => {
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname,
    });
    if (error) {
      userLoginError.textContent = error.message || "Could not send password reset email.";
      userLoginError.hidden = false;
      return;
    }
    userLoginError.hidden = true;
    showToast(`Password reset link sent to ${email} (check Spam if not in Inbox).`);
  });
});

userLoginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!sb) return;
  userLoginError.hidden = true;

  withBusyButton(e.target, async () => {
    const email = document.getElementById("user-login-id").value.trim().toLowerCase();
    const password = document.getElementById("user-login-pass").value;

    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      userLoginError.textContent = error.message || "Invalid email or password.";
      userLoginError.hidden = false;
      return;
    }

    e.target.reset();
    closeLoginModal();
    await refreshSessionAndData();
    showToast("Signed in successfully!");
    document.getElementById("dashboard").scrollIntoView({ behavior: "smooth" });
  });
});

adminLoginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!sb) return;
  adminLoginError.hidden = true;

  withBusyButton(e.target, async () => {
    const email = document.getElementById("admin-login-email").value.trim().toLowerCase();
    const password = document.getElementById("admin-login-pass").value;

    state.skipAuthEvent = true;
    try {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        adminLoginError.textContent = error.message || "Invalid administrator credentials.";
        adminLoginError.hidden = false;
        return;
      }

      const { data: isAdmin, error: rpcErr } = await sb.rpc("check_is_admin");
      if (rpcErr || !isAdmin) {
        await sb.auth.signOut();
        adminLoginError.textContent = "This account does not have Administrator privileges.";
        adminLoginError.hidden = false;
        return;
      }
    } finally {
      state.skipAuthEvent = false;
    }

    e.target.reset();
    closeLoginModal();
    await refreshSessionAndData();
    showToast("Welcome back, Administrator!");
    document.getElementById("admin-panel").scrollIntoView({ behavior: "smooth" });
  });
});

async function logout() {
  if (sb) await sb.auth.signOut();
  state.user = null;
  state.isAdmin = false;
  state.currentMember = null;
  state.members = [];
  state.salesLog = [];
  state.ledger = [];
  state.admins = [];
  applyAuthUI();
  renderDashboard();
  showToast("You have been logged out.");
}

document.getElementById("logout-btn").addEventListener("click", logout);
document.getElementById("admin-logout-btn").addEventListener("click", logout);
const mobileLogoutBtn = document.getElementById("mobile-logout-btn");
if (mobileLogoutBtn) mobileLogoutBtn.addEventListener("click", logout);

const goToPortal = () => {
  if (isAdminSession()) {
    document.getElementById("admin-panel").scrollIntoView({ behavior: "smooth" });
  } else {
    document.getElementById("dashboard").scrollIntoView({ behavior: "smooth" });
  }
};
document.getElementById("goto-portal-btn").addEventListener("click", goToPortal);
const mobilePortalBtn = document.getElementById("mobile-portal-btn");
if (mobilePortalBtn) mobilePortalBtn.addEventListener("click", goToPortal);

function applyAuthUI() {
  const guestActions = document.getElementById("auth-guest-actions");
  const sessionActions = document.getElementById("auth-session-actions");
  const mobileGuestActions = document.getElementById("mobile-guest-actions");
  const mobileSessionActions = document.getElementById("mobile-session-actions");
  const rolePill = document.getElementById("session-role-pill");
  const gotoBtn = document.getElementById("goto-portal-btn");
  const adminSection = document.getElementById("admin-panel");
  const accessBanner = document.getElementById("member-access-banner");

  if (!state.user) {
    guestActions.hidden = false;
    sessionActions.hidden = true;
    if (mobileGuestActions) mobileGuestActions.hidden = false;
    if (mobileSessionActions) mobileSessionActions.hidden = true;
    adminSection.hidden = true;
    accessBanner.hidden = false;
    return;
  }

  guestActions.hidden = true;
  sessionActions.hidden = false;
  if (mobileGuestActions) mobileGuestActions.hidden = true;
  if (mobileSessionActions) mobileSessionActions.hidden = false;
  accessBanner.hidden = true;

  if (isAdminSession()) {
    rolePill.textContent = "Admin";
    rolePill.className = "role-pill admin";
    gotoBtn.textContent = "Admin Panel";
    if (mobilePortalBtn) mobilePortalBtn.textContent = "Admin Panel";
    adminSection.hidden = false;
  } else {
    rolePill.textContent = "Member";
    rolePill.className = "role-pill";
    gotoBtn.textContent = "My Portal";
    if (mobilePortalBtn) mobilePortalBtn.textContent = "My Portal";
    adminSection.hidden = true;
  }
}

/* =========================================
   Admin Panel (Atomic RPCs, Search, Pagination & CSV Export)
   ========================================= */
function fillMemberSelect(selectEl, placeholderLabel, includeNone = false) {
  if (!selectEl) return;
  const prev = selectEl.value;
  const options = [];
  if (includeNone) {
    options.push(`<option value="">${escapeHTML(placeholderLabel)}</option>`);
  } else if (state.members.length === 0) {
    options.push(`<option value="">No members yet</option>`);
  }
  state.members.forEach((m) => {
    options.push(`<option value="${escapeHTML(m.id)}">${escapeHTML(m.name)} (${escapeHTML(m.id)})</option>`);
  });
  selectEl.innerHTML = options.join("");
  if (prev && (prev === "" || state.members.some((m) => m.id === prev))) {
    selectEl.value = prev;
  }
}

function getFilteredMembers() {
  const q = state.memberSearch.trim().toLowerCase();
  if (!q) return state.members;
  return state.members.filter(
    (m) =>
      m.id.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      (m.email && m.email.toLowerCase().includes(q)) ||
      (m.city && m.city.toLowerCase().includes(q))
  );
}

function renderAdminMembersTable() {
  const tbody = document.getElementById("admin-members-tbody");
  const pagBar = document.getElementById("admin-pagination");
  const pageInfo = document.getElementById("admin-page-info");
  const prevBtn = document.getElementById("admin-prev-page");
  const nextBtn = document.getElementById("admin-next-page");

  const filtered = getFilteredMembers();
  const totalPages = Math.max(1, Math.ceil(filtered.length / MEMBERS_PER_PAGE));
  if (state.memberPage > totalPages) state.memberPage = totalPages;

  const startIdx = (state.memberPage - 1) * MEMBERS_PER_PAGE;
  const pageRows = filtered.slice(startIdx, startIdx + MEMBERS_PER_PAGE);

  tbody.innerHTML = pageRows.length
    ? pageRows
        .map((m) => {
          const effLimit = getEffectiveLimit(m);
          const crossed = m.volume >= effLimit;
          const payable = calcMemberCommission(m);
          const isPaid = m.payout_status === "Paid";
          const isSusp = m.status === "Suspended";
          const l1Count = getDirectChildren(m.id).length;
          const l2Count = getL2Children(m.id).length;
          return `
            <tr>
              <td>
                <code>${escapeHTML(m.id)}</code><br />
                <span class="status-pill-sm ${isSusp ? "suspended" : "ok"}">${escapeHTML(m.status || "Active")}</span>
              </td>
              <td><strong>${escapeHTML(m.name)}</strong><br /><small class="muted">${escapeHTML(m.city || "—")}</small></td>
              <td><strong>${formatINR(m.volume)}</strong></td>
              <td>
                <span class="status-pill-sm ${crossed ? "ok" : "pending"}">${crossed ? "Limit Crossed" : "Below Limit"}</span><br />
                <small class="muted">${m.custom_limit !== null ? "Custom: " + formatINR(effLimit) : "Global: " + formatINR(effLimit)}</small>
              </td>
              <td>
                <div class="admin-pct-wrap">
                  <input type="number" class="admin-pct-input" data-rate-input="${escapeHTML(m.id)}" value="${Number(m.assigned_rate)}" min="0" max="50" step="0.5" aria-label="Commission percent for ${escapeHTML(m.name)}" />
                  <button class="btn btn-outline btn-xs" data-admin-action="set-rate" data-id="${escapeHTML(m.id)}" type="button">Set %</button>
                </div>
              </td>
              <td>${l1Count} L1 / ${l2Count} L2</td>
              <td><strong>${formatINR(payable)}</strong><br /><small class="muted">Bonus: ${formatINR(m.bonus_earned)}</small></td>
              <td><span class="status-pill-sm ${isPaid ? "paid" : "pending"}">${escapeHTML(m.payout_status)}</span></td>
              <td class="text-right">
                <div class="table-actions">
                  <button class="btn btn-outline btn-xs" data-admin-action="edit-member" data-id="${escapeHTML(m.id)}" type="button">Edit</button>
                  <button class="btn btn-primary btn-xs" data-admin-action="toggle-pay" data-id="${escapeHTML(m.id)}" type="button">${isPaid ? "Reopen" : "Approve"}</button>
                  <button class="btn btn-outline btn-xs" data-admin-action="toggle-status" data-id="${escapeHTML(m.id)}" type="button">${isSusp ? "Activate" : "Suspend"}</button>
                  <button class="btn btn-danger-outline btn-xs" data-admin-action="remove" data-id="${escapeHTML(m.id)}" type="button">Remove</button>
                </div>
              </td>
            </tr>`;
        })
        .join("")
    : `<tr><td colspan="9" class="muted" style="text-align:center;">${state.members.length ? "No matching members found." : "No members yet. Pre-register a member above or share your Join Club page."}</td></tr>`;

  if (pagBar) {
    pagBar.hidden = filtered.length <= MEMBERS_PER_PAGE;
    pageInfo.textContent = `Page ${state.memberPage} of ${totalPages} (${filtered.length} members)`;
    prevBtn.disabled = state.memberPage <= 1;
    nextBtn.disabled = state.memberPage >= totalPages;
  }
}

function renderAdminPanel() {
  if (!isAdminSession()) return;

  const totalMembers = state.members.length;
  const crossedCount = state.members.filter((m) => m.volume >= getEffectiveLimit(m)).length;
  const totalVolume = state.members.reduce((sum, m) => sum + (Number(m.volume) || 0), 0);
  const totalPayable = state.members.reduce((sum, m) => sum + calcMemberCommission(m), 0);

  document.getElementById("admin-kpi-members").textContent = totalMembers;
  document.getElementById("admin-kpi-active").textContent = `${crossedCount} crossed limit`;
  document.getElementById("admin-kpi-volume").textContent = formatINR(totalVolume);
  document.getElementById("admin-kpi-limit").textContent = formatINR(state.limit);
  document.getElementById("admin-kpi-rule-sub").textContent =
    `Default ${state.defaultRate}% • ${formatINR(state.refBonus)} ref`;
  document.getElementById("admin-kpi-payable").textContent = formatINR(totalPayable);

  document.getElementById("admin-limit-input").value = state.limit;
  document.getElementById("admin-mode-input").value = state.mode;
  document.getElementById("admin-rate-input").value = state.defaultRate;
  document.getElementById("admin-ref-input").value = state.refBonus;
  document.getElementById("admin-l2-input").value = state.l2Bonus;
  const annInput = document.getElementById("admin-announcement-input");
  if (annInput) annInput.value = state.announcement || "";

  fillMemberSelect(document.getElementById("admin-sale-member"), "Select member", false);
  fillMemberSelect(document.getElementById("admin-bonus-member"), "Select member", false);
  fillMemberSelect(document.getElementById("admin-new-sponsor"), "None (Top-Level Root)", true);
  fillMemberSelect(document.getElementById("map-child-select"), "Select member", false);
  fillMemberSelect(document.getElementById("map-sponsor-select"), "None (Make Top-Level Root)", true);
  fillMemberSelect(document.getElementById("map-root-select"), "All Top-Level Roots", true);

  renderAdminMembersTable();

  // Connection Map Tree View
  const adminOrgTree = document.getElementById("admin-org-tree");
  const rootSelect = document.getElementById("map-root-select");
  if (rootSelect && state.selectedTreeRootId) rootSelect.value = state.selectedTreeRootId;

  if (state.members.length === 0) {
    adminOrgTree.innerHTML = `<p class="muted" style="text-align:center;">No members in the connection map yet.</p>`;
  } else if (state.selectedTreeRootId) {
    const selectedRoot = state.members.find((m) => m.id === state.selectedTreeRootId) || state.members[0];
    adminOrgTree.innerHTML = buildHierarchyTreeHTML(selectedRoot);
  } else {
    const roots = state.members.filter((m) => !m.sponsor_id);
    const displayRoots = roots.length ? roots : [state.members[0]];
    adminOrgTree.innerHTML = displayRoots
      .map((root) => `<div style="margin-bottom:1.5rem;">${buildHierarchyTreeHTML(root)}</div>`)
      .join("");
  }

  // Verified Sales Audit Log (with search filter)
  const salesLogBody = document.getElementById("admin-sales-log-tbody");
  const aq = state.auditSearch.trim().toLowerCase();
  const filteredSales = aq
    ? state.salesLog.filter(
        (s) =>
          s.member_name.toLowerCase().includes(aq) ||
          s.member_id.toLowerCase().includes(aq) ||
          s.note.toLowerCase().includes(aq)
      )
    : state.salesLog;

  salesLogBody.innerHTML = filteredSales.length
    ? filteredSales
        .map(
          (entry) => `
          <tr>
            <td>${escapeHTML(formatShortDate(entry.created_at))}</td>
            <td><strong>${escapeHTML(entry.member_name)}</strong><br /><small class="muted">${escapeHTML(entry.member_id)}</small></td>
            <td>${escapeHTML(entry.note)}</td>
            <td><span class="status-pill-sm ok">Admin</span></td>
            <td class="text-right"><strong>${formatINR(entry.amount)}</strong></td>
            <td class="text-right">
              <button class="btn btn-danger-outline btn-xs" data-void-sale="${escapeHTML(entry.id)}" type="button">Void</button>
            </td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted" style="text-align:center;">No verified sales matching filter.</td></tr>`;

  // Authorized Admins Table
  const adminDirBody = document.getElementById("admin-directory-tbody");
  if (adminDirBody) {
    const myEmail = (state.user?.email || "").toLowerCase();
    adminDirBody.innerHTML = state.admins.length
      ? state.admins
          .map((adm) => {
            const isSelf = adm.email.toLowerCase() === myEmail;
            return `
              <tr>
                <td><strong>${escapeHTML(adm.email)}</strong> ${isSelf ? '<span class="status-pill-sm ok">You</span>' : ""}</td>
                <td>${escapeHTML(formatShortDate(adm.created_at))}</td>
                <td class="text-right">
                  ${isSelf
                    ? `<span class="muted">Protected</span>`
                    : `<button class="btn btn-danger-outline btn-xs" data-remove-admin="${escapeHTML(adm.email)}" type="button">Revoke</button>`}
                </td>
              </tr>`;
          })
          .join("")
      : `<tr><td colspan="3" class="muted" style="text-align:center;">No admins listed.</td></tr>`;
  }
}

// Search & Pagination listeners
const searchInput = document.getElementById("admin-member-search");
if (searchInput) {
  searchInput.addEventListener("input", (e) => {
    state.memberSearch = e.target.value;
    state.memberPage = 1;
    renderAdminMembersTable();
  });
}

document.getElementById("admin-prev-page").addEventListener("click", () => {
  if (state.memberPage > 1) {
    state.memberPage -= 1;
    renderAdminMembersTable();
  }
});

document.getElementById("admin-next-page").addEventListener("click", () => {
  const totalPages = Math.max(1, Math.ceil(getFilteredMembers().length / MEMBERS_PER_PAGE));
  if (state.memberPage < totalPages) {
    state.memberPage += 1;
    renderAdminMembersTable();
  }
});

const auditSearchInput = document.getElementById("admin-audit-search");
if (auditSearchInput) {
  auditSearchInput.addEventListener("input", (e) => {
    state.auditSearch = e.target.value;
    renderAdminPanel();
  });
}

// Bulk Actions & Audit CSV Export (Admin Only)
document.getElementById("bulk-approve-btn").addEventListener("click", (e) => {
  if (!isAdminSession()) return;
  withBusyButton(e.currentTarget, async () => {
    const { data: count, error } = await sb.rpc("admin_bulk_approve_payouts");
    if (error) {
      showToast("Bulk approve failed: " + error.message);
      return;
    }
    await refreshSessionAndData();
    showToast(`Approved payouts for ${count || 0} pending active member(s).`);
  });
});

document.getElementById("bulk-sync-rate-btn").addEventListener("click", (e) => {
  if (!isAdminSession()) return;
  withBusyButton(e.currentTarget, async () => {
    const { data: count, error } = await sb.rpc("admin_sync_default_rate");
    if (error) {
      showToast("Sync failed: " + error.message);
      return;
    }
    await refreshSessionAndData();
    showToast(`Applied default ${state.defaultRate}% to ${count || 0} active member(s) at 0%.`);
  });
});

document.getElementById("export-audit-csv-btn").addEventListener("click", () => {
  if (!isAdminSession() || state.salesLog.length === 0) {
    showToast("No verified sales to export yet.");
    return;
  }
  const csvSafe = (val) => {
    const str = String(val ?? "");
    const neutralized = /^[=+\-@]/.test(str) ? `'${str}` : str;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };
  const headers = ["Date", "Member ID", "Member Name", "Product / Order Note", "Sale Amount (INR)"];
  const rows = state.salesLog.map((s) =>
    [new Date(s.created_at).toISOString(), s.member_id, s.member_name, s.note, s.amount].map(csvSafe).join(",")
  );
  const blob = new Blob([headers.join(",") + "\n" + rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `cotton-club-sales-audit-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("Exported Verified Sales Audit CSV!");
});

// CSV Payout Export (Admin Only)
document.getElementById("export-csv-btn").addEventListener("click", () => {
  if (!isAdminSession()) return;
  if (state.members.length === 0) {
    showToast("No members to export yet.");
    return;
  }

  const csvSafe = (val) => {
    const str = String(val ?? "");
    const neutralized = /^[=+\-@]/.test(str) ? `'${str}` : str;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };

  const headers = [
    "Member ID",
    "Status",
    "Name",
    "Email",
    "Phone",
    "City",
    "Sponsor ID",
    "Cotton Volume (INR)",
    "Effective Limit (INR)",
    "Limit Crossed",
    "Assigned %",
    "Sales Commission (INR)",
    "Performance Bonus (INR)",
    "Total Payable (INR)",
    "Payout Status",
  ];

  const rows = state.members.map((m) => {
    const effLimit = getEffectiveLimit(m);
    const salesComm = calcSalesCommission(m);
    const totalPay = calcMemberCommission(m);
    return [
      m.id,
      m.status || "Active",
      m.name,
      m.email,
      m.phone,
      m.city,
      m.sponsor_id || "",
      m.volume,
      effLimit,
      m.volume >= effLimit ? "Yes" : "No",
      m.assigned_rate,
      salesComm.toFixed(2),
      Number(m.bonus_earned).toFixed(2),
      totalPay.toFixed(2),
      m.payout_status,
    ]
      .map(csvSafe)
      .join(",");
  });

  const blob = new Blob([headers.join(",") + "\n" + rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `cotton-club-payouts-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("Exported Cotton Club payout CSV!");
});

// Atomic Record Verified Sale (Admin Only)
document.getElementById("admin-sale-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  withBusyButton(e.target, async () => {
    const memberId = document.getElementById("admin-sale-member").value;
    const amount = Number(document.getElementById("admin-sale-amount").value) || 0;
    const note = document.getElementById("admin-sale-note").value.trim() || "Verified Cotton Order";
    if (!memberId || amount <= 0) {
      showToast("Select a valid member and positive sale amount.");
      return;
    }

    const { error } = await sb.rpc("admin_record_sale", {
      p_member_id: memberId,
      p_amount: amount,
      p_note: note,
    });
    if (error) {
      showToast("Failed to record sale: " + error.message);
      return;
    }

    e.target.reset();
    await refreshSessionAndData();
    showToast(`Recorded ${formatINR(amount)} verified sale!`);
  });
});

// Atomic Award Performance Bonus (Admin Only)
document.getElementById("admin-bonus-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  withBusyButton(e.target, async () => {
    const memberId = document.getElementById("admin-bonus-member").value;
    const category = document.getElementById("admin-bonus-category").value;
    const amount = Number(document.getElementById("admin-bonus-amount").value) || 0;
    const note = document.getElementById("admin-bonus-note").value.trim() || "Performance Bonus";
    if (!memberId || amount <= 0) {
      showToast("Select a valid member and positive bonus amount.");
      return;
    }

    const { error } = await sb.rpc("admin_award_bonus", {
      p_member_id: memberId,
      p_amount: amount,
      p_category: category,
      p_note: note,
    });
    if (error) {
      showToast("Failed to award bonus: " + error.message);
      return;
    }

    e.target.reset();
    await refreshSessionAndData();
    showToast(`Awarded ${formatINR(amount)} performance bonus!`);
  });
});

// Void Mistaken Sale (Admin Only)
document.getElementById("admin-sales-log-tbody").addEventListener("click", (e) => {
  if (!isAdminSession()) return;
  const btn = e.target.closest("[data-void-sale]");
  if (!btn) return;
  const saleId = btn.dataset.voidSale;

  withBusyButton(btn, async () => {
    const { error } = await sb.rpc("admin_void_sale", { p_sale_id: saleId });
    if (error) {
      showToast("Could not reverse sale: " + error.message);
      return;
    }
    await refreshSessionAndData();
    showToast("Sale entry reversed and volume adjusted.");
  });
});

// Save Global Rules (Admin Only)
document.getElementById("admin-rules-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  withBusyButton(e.target, async () => {
    const limit_amount = Math.max(0, Number(document.getElementById("admin-limit-input").value) || 0);
    const calc_mode = document.getElementById("admin-mode-input").value;
    const default_rate = Math.max(0, Math.min(50, Number(document.getElementById("admin-rate-input").value) || 0));
    const ref_bonus = Math.max(0, Number(document.getElementById("admin-ref-input").value) || 0);
    const l2_bonus = Math.max(0, Number(document.getElementById("admin-l2-input").value) || 0);
    const announcement = (document.getElementById("admin-announcement-input")?.value || "").trim();

    const { error } = await sb
      .from("settings")
      .update({ limit_amount, calc_mode, default_rate, ref_bonus, l2_bonus, announcement, updated_at: new Date().toISOString() })
      .eq("id", 1);

    if (error) {
      showToast("Error saving rules: " + error.message);
      return;
    }

    await refreshSessionAndData();
    showToast("Global commission rules saved to Supabase!");
  });
});

// Pre-Register Club Member (Admin Only)
document.getElementById("admin-add-member-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  withBusyButton(e.target, async () => {
    const name = document.getElementById("admin-new-name").value.trim();
    const city = document.getElementById("admin-new-city").value.trim();
    const email = document.getElementById("admin-new-email").value.trim().toLowerCase();
    const phone = document.getElementById("admin-new-phone").value.trim();
    const rate = Math.max(0, Math.min(50, Number(document.getElementById("admin-new-rate").value) || 0));
    const sponsor_id = document.getElementById("admin-new-sponsor").value || null;
    const newId = generateMemberId(name);

    const { error } = await sb.from("members").insert({
      id: newId,
      name,
      email,
      phone,
      city,
      sponsor_id,
      volume: 0,
      assigned_rate: rate,
      bonus_earned: 0,
      payout_status: "Pending",
    });

    if (error) {
      showToast("Error adding member: " + error.message);
      return;
    }

    e.target.reset();
    await refreshSessionAndData();
    showToast(`Added ${name} (${newId}) with ${rate}% assigned.`);
  });
});

// Connection Mapping Operation (Admin Only — Atomic Server Cycle Check)
document.getElementById("admin-link-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  withBusyButton(e.target, async () => {
    const childId = document.getElementById("map-child-select").value;
    const newSponsorId = document.getElementById("map-sponsor-select").value || null;
    const member = state.members.find((m) => m.id === childId);
    if (!member) return;

    if (wouldCreateCycle(childId, newSponsorId)) {
      showToast("Invalid connection: cannot link a member under themselves or their own downline.");
      return;
    }

    const { error } = await sb.rpc("admin_link_member", {
      p_member_id: childId,
      p_sponsor_id: newSponsorId,
    });
    if (error) {
      showToast("Connection failed: " + error.message);
      return;
    }

    await refreshSessionAndData();
    showToast(
      newSponsorId
        ? `Connected ${member.name} under ${newSponsorId}.`
        : `${member.name} is now a Top-Level Root sponsor.`
    );
  });
});

document.getElementById("map-root-select").addEventListener("change", (e) => {
  state.selectedTreeRootId = e.target.value;
  renderAdminPanel();
});

// Member Directory Table Actions (Admin Only)
document.getElementById("admin-members-tbody").addEventListener("click", (e) => {
  if (!isAdminSession()) return;
  const btn = e.target.closest("[data-admin-action]");
  if (!btn) return;
  const action = btn.dataset.adminAction;
  const id = btn.dataset.id;
  const member = state.members.find((m) => m.id === id);
  if (!member) return;

  withBusyButton(btn, async () => {
    if (action === "edit-member") {
      openEditMemberModal(member);
      return;
    } else if (action === "set-rate") {
      const input = document.querySelector(`[data-rate-input="${CSS.escape(member.id)}"]`);
      const newRate = Math.max(0, Math.min(50, Number(input?.value) || 0));
      const { error } = await sb.from("members").update({ assigned_rate: newRate }).eq("id", member.id);
      if (error) {
        showToast("Error updating %: " + error.message);
        return;
      }
      showToast(`Assigned ${newRate}% commission to ${member.name}.`);
    } else if (action === "toggle-pay") {
      const nextStatus = member.payout_status === "Paid" ? "Pending" : "Paid";
      const { error } = await sb.from("members").update({ payout_status: nextStatus }).eq("id", member.id);
      if (error) {
        showToast("Error updating payout: " + error.message);
        return;
      }
      showToast(`${member.name} payout marked as ${nextStatus}.`);
    } else if (action === "toggle-status") {
      const nextAccStatus = member.status === "Suspended" ? "Active" : "Suspended";
      const { error } = await sb.from("members").update({ status: nextAccStatus }).eq("id", member.id);
      if (error) {
        showToast("Error updating account status: " + error.message);
        return;
      }
      showToast(`${member.name} is now ${nextAccStatus}.`);
    } else if (action === "remove") {
      const { error } = await sb.rpc("admin_delete_member", { p_member_id: member.id });
      if (error) {
        showToast("Error removing member: " + error.message);
        return;
      }
      if (state.selectedTreeRootId === id) state.selectedTreeRootId = "";
      showToast(`Removed ${member.name} and safely preserved downline links.`);
    }

    await refreshSessionAndData();
  });
});

/* =========================================
   Edit Member Modal & Admin Access Management
   ========================================= */
const editMemberModal = document.getElementById("edit-member-modal");

function openEditMemberModal(member) {
  if (!editMemberModal || !member) return;
  document.getElementById("edit-member-id").value = member.id;
  document.getElementById("edit-member-subtitle").textContent = `Member ID: ${member.id} (${member.email})`;
  document.getElementById("edit-member-name").value = member.name || "";
  document.getElementById("edit-member-city").value = member.city || "";
  document.getElementById("edit-member-phone").value = member.phone || "";
  document.getElementById("edit-member-rate").value = Number(member.assigned_rate) || 0;
  document.getElementById("edit-member-limit").value = member.custom_limit !== null ? member.custom_limit : "";
  document.getElementById("edit-member-status").value = member.status || "Active";
  editMemberModal.hidden = false;
  document.getElementById("edit-member-name").focus();
}

function closeEditMemberModal() {
  if (editMemberModal) editMemberModal.hidden = true;
}

document.getElementById("close-edit-member-modal").addEventListener("click", closeEditMemberModal);
editMemberModal.addEventListener("click", (e) => {
  if (e.target === editMemberModal) closeEditMemberModal();
});

document.getElementById("edit-member-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  withBusyButton(e.target, async () => {
    const id = document.getElementById("edit-member-id").value;
    const name = document.getElementById("edit-member-name").value.trim();
    const city = document.getElementById("edit-member-city").value.trim();
    const phone = document.getElementById("edit-member-phone").value.trim();
    const assigned_rate = Math.max(0, Math.min(50, Number(document.getElementById("edit-member-rate").value) || 0));
    const limitRaw = document.getElementById("edit-member-limit").value.trim();
    const custom_limit = limitRaw === "" ? null : Math.max(0, Number(limitRaw) || 0);
    const status = document.getElementById("edit-member-status").value;

    const { error } = await sb
      .from("members")
      .update({ name, city, phone, assigned_rate, custom_limit, status })
      .eq("id", id);

    if (error) {
      showToast("Failed to update member: " + error.message);
      return;
    }

    closeEditMemberModal();
    await refreshSessionAndData();
    showToast(`Updated profile & limits for ${name}.`);
  });
});

document.getElementById("admin-add-admin-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  withBusyButton(e.target, async () => {
    const email = document.getElementById("new-admin-email").value.trim().toLowerCase();
    if (!email) return;

    const { error } = await sb.from("admin_directory").insert({
      email,
      added_by: state.user.id,
    });
    if (error) {
      showToast("Could not add admin: " + error.message);
      return;
    }
    e.target.reset();
    await refreshSessionAndData();
    showToast(`Granted Admin access to ${email}.`);
  });
});

document.getElementById("admin-directory-tbody").addEventListener("click", (e) => {
  if (!isAdminSession()) return;
  const btn = e.target.closest("[data-remove-admin]");
  if (!btn) return;
  const email = btn.dataset.removeAdmin;
  if (email.toLowerCase() === (state.user?.email || "").toLowerCase()) {
    showToast("You cannot revoke your own currently active Admin session.");
    return;
  }

  withBusyButton(btn, async () => {
    const { error } = await sb.from("admin_directory").delete().eq("email", email);
    if (error) {
      showToast("Could not revoke admin: " + error.message);
      return;
    }
    await refreshSessionAndData();
    showToast(`Revoked Admin access for ${email}.`);
  });
});

/* =========================================
   Auth State Listener & Boot
   ========================================= */
document.getElementById("year").textContent = new Date().getFullYear();

if (sb) {
  sb.auth.onAuthStateChange(async (event) => {
    if (state.skipAuthEvent) return;
    if (event === "PASSWORD_RECOVERY") {
      const newPass = window.prompt("Enter your new Cotton Club password (min 8 chars, letters & numbers):");
      if (newPass && newPass.trim().length >= 8) {
        const { error } = await sb.auth.updateUser({ password: newPass.trim() });
        showToast(error ? error.message : "Password updated! You are now signed in.");
      } else if (newPass !== null) {
        showToast("Password must be at least 8 characters.");
      }
      refreshSessionAndData();
      return;
    }
    if (event === "SIGNED_IN" || event === "USER_UPDATED") {
      if (window.location.hash.includes("access_token") || window.location.hash.includes("type=signup")) {
        history.replaceState(null, "", window.location.pathname + window.location.search);
        showToast("Email verified! Welcome to MothersTextiles Cotton Club.");
      }
      refreshSessionAndData();
    } else if (event === "SIGNED_OUT") {
      refreshSessionAndData();
    }
  });
}

refreshSessionAndData();
