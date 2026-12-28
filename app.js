/* MothersTextiles — Cotton Club | Live Supabase Backend Client (Zero Hardcoded Passwords) */

const sb = window.mtSupabase;

const TIERS = [
  { name: "Club Member", min: 0, rate: 0, refBonus: 250, l2Bonus: 0 },
  { name: "Cotton Advocate", min: 10000, rate: 5, refBonus: 500, l2Bonus: 150 },
  { name: "Loom Partner", min: 25000, rate: 8, refBonus: 750, l2Bonus: 250 },
  { name: "Weaver Leader", min: 50000, rate: 12, refBonus: 1000, l2Bonus: 400 },
  { name: "Heritage Ambassador", min: 100000, rate: 15, refBonus: 1500, l2Bonus: 600 },
];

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

function getTierForVolume(volume) {
  let matched = TIERS[0];
  for (const tier of TIERS) {
    if (Number(volume) >= tier.min) matched = tier;
  }
  return matched;
}

/* =========================================
   In-Memory State (Synced Live from Supabase)
   ========================================= */
const state = {
  user: null,          // Supabase auth user
  isAdmin: false,      // Checked strictly server-side via rpc('check_is_admin')
  currentMember: null, // Logged-in member row (if Member)
  limit: 10000,
  mode: "total",
  defaultRate: 0,
  refBonus: 500,
  l2Bonus: 200,
  selectedTreeRootId: "",
  members: [],
  salesLog: [],
  ledger: [],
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
  }, 3400);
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
  if (!error && data) {
    state.limit = Number(data.limit_amount) || 10000;
    state.mode = data.calc_mode || "total";
    state.defaultRate = Number(data.default_rate) || 0;
    state.refBonus = Number(data.ref_bonus) || 500;
    state.l2Bonus = Number(data.l2_bonus) || 200;
  }
  const heroLimit = document.getElementById("hero-limit-display");
  const heroRate = document.getElementById("hero-rate-display");
  const heroRef = document.getElementById("hero-ref-display");
  if (heroLimit) heroLimit.textContent = formatINR(state.limit);
  if (heroRate) heroRate.textContent = `${state.defaultRate}%`;
  if (heroRef) heroRef.textContent = formatINR(state.refBonus);

  const cardLimit = document.getElementById("rule-card-limit");
  const cardMode = document.getElementById("rule-card-mode");
  const cardRate = document.getElementById("rule-card-rate");
  const cardRef = document.getElementById("rule-card-ref");
  const cardL2 = document.getElementById("rule-card-l2");
  if (cardLimit) cardLimit.textContent = formatINR(state.limit);
  if (cardMode) cardMode.textContent = state.mode === "excess" ? "Excess Above Limit" : "Full Volume";
  if (cardRate) cardRate.textContent = `${state.defaultRate}%`;
  if (cardRef) cardRef.textContent = `${formatINR(state.refBonus)} / person`;
  if (cardL2) cardL2.textContent = `${formatINR(state.l2Bonus)} / person`;
}

async function refreshSessionAndData() {
  if (!sb) {
    showToast("Database client unavailable.");
    return;
  }

  await loadGlobalSettings();

  const { data: sessionData } = await sb.auth.getSession();
  state.user = sessionData?.session?.user || null;
  state.isAdmin = false;
  state.currentMember = null;
  state.members = [];
  state.salesLog = [];
  state.ledger = [];

  if (state.user) {
    const { data: adminFlag } = await sb.rpc("check_is_admin");
    state.isAdmin = Boolean(adminFlag);

    const { data: memberRows, error: mErr } = await sb
      .from("members")
      .select("id, user_id, name, email, phone, city, sponsor_id, volume, assigned_rate, payout_status, created_at")
      .order("created_at", { ascending: false });

    if (!mErr && Array.isArray(memberRows)) {
      state.members = memberRows.map((m) => ({
        ...m,
        volume: Number(m.volume) || 0,
        assigned_rate: Number(m.assigned_rate) || 0,
      }));
      state.currentMember = state.members.find((m) => m.user_id === state.user.id) || null;
    }

    const { data: ledgerRows } = await sb
      .from("ledger")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(40);
    state.ledger = Array.isArray(ledgerRows) ? ledgerRows : [];

    if (state.isAdmin) {
      const { data: salesRows } = await sb
        .from("sales_log")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      state.salesLog = Array.isArray(salesRows) ? salesRows : [];
    }
  }

  applyAuthUI();
  updateCalculator();
  renderDashboard();
  renderAdminPanel();
}

/* =========================================
   Interactive Commission Calculator (Read-Only %)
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
const autoTierToggle = document.getElementById("auto-tier-toggle");

function updateCalculator() {
  if (!calcVolume) return;
  const volume = Number(calcVolume.value) || 0;
  const referrals = Number(calcReferrals.value) || 0;
  const l2Count = Number(calcL2Count.value) || 0;

  // Strictly lock calculator rules to Admin's Supabase settings
  const limit = Math.max(0, Number(state.limit) || 0);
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
   Tree Hierarchy Helpers & Cycle Protection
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

function buildHierarchyTreeHTML(rootMember, depth = 0, seen = new Set()) {
  if (!rootMember || depth > 5 || seen.has(rootMember.id)) {
    return `<p class="muted" style="text-align:center;">No members connected yet. Add members or link sponsors to build the connection tree.</p>`;
  }

  seen.add(rootMember.id);
  const children = getDirectChildren(rootMember.id).filter((c) => !seen.has(c.id));

  const renderNode = (node, levelClass, roleLabel) => `
    <div class="tree-node ${levelClass}">
      <span class="tree-role">${roleLabel}</span>
      <div class="tree-name">${escapeHTML(node.name)}</div>
      <div class="tree-sub">${escapeHTML(node.id)} &bull; ${escapeHTML(node.city || "—")}</div>
      <div class="tree-stats">${formatINR(node.volume)} &bull; ${Number(node.assigned_rate)}% (Admin)</div>
    </div>`;

  const childrenHtml = children.length
    ? `<div class="tree-stem"></div>
       <div class="tree-children ${children.length === 1 ? "single" : ""}">
         ${children
           .map((child) => {
             const grandChildren = getDirectChildren(child.id).filter((g) => !seen.has(g.id));
             const subHtml = grandChildren.length
               ? `<div class="tree-stem"></div>
                  <div class="tree-children ${grandChildren.length === 1 ? "single" : ""}">
                    ${grandChildren
                      .map((gc) => `<div class="tree-branch">${renderNode(gc, "l2", "Level 2")}</div>`)
                      .join("")}
                  </div>`
               : "";
             return `<div class="tree-branch">${renderNode(child, "l1", "Level 1")}${subHtml}</div>`;
           })
           .join("")}
       </div>`
    : `<p class="muted" style="margin-top:0.85rem;font-size:0.82rem;">No direct connections linked under this member yet.</p>`;

  return `<div class="tree-chart">${renderNode(rootMember, "root", "Sponsor Root")}${childrenHtml}</div>`;
}

function calcMemberCommission(member) {
  if (!member) return 0;
  const vol = Number(member.volume) || 0;
  const rate = Number(member.assigned_rate) || 0;
  const crossed = vol >= state.limit;
  const eligible = crossed
    ? state.mode === "excess"
      ? Math.max(0, vol - state.limit)
      : vol
    : 0;
  const salesComm = (eligible * rate) / 100;
  const l1Count = getDirectChildren(member.id).length;
  const l2Count = getL2Children(member.id).length;
  return salesComm + l1Count * state.refBonus + l2Count * state.l2Bonus;
}

/* =========================================
   Member Dashboard Rendering
   ========================================= */
function renderDashboard() {
  const activeMember = state.currentMember;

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

  const tier = getTierForVolume(activeMember.volume);
  const limitCrossed = activeMember.volume >= state.limit;
  const activeRate = Number(activeMember.assigned_rate) || 0;
  const l1Members = getDirectChildren(activeMember.id);
  const l2Members = getL2Children(activeMember.id);
  const eligibleVol = limitCrossed
    ? state.mode === "excess"
      ? Math.max(0, activeMember.volume - state.limit)
      : activeMember.volume
    : 0;
  const salesComm = (eligibleVol * activeRate) / 100;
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
  document.getElementById("dash-tier-badge").textContent = tier.name;

  document.getElementById("kpi-volume").textContent = formatINR(activeMember.volume);
  document.getElementById("kpi-limit-note").textContent = limitCrossed
    ? `Crossed ${formatINR(state.limit)} limit`
    : `${formatINR(state.limit - activeMember.volume)} to unlock limit`;
  document.getElementById("kpi-referrals").textContent = l1Members.length;
  document.getElementById("kpi-ref-foot").textContent = `${l2Members.length} Level 2 team members`;
  document.getElementById("kpi-rate").textContent = `${activeRate}%`;
  document.getElementById("kpi-sales-amt").textContent = `${formatINR(salesComm)} (Assigned by Admin)`;
  document.getElementById("kpi-total").textContent = formatINR(totalComm);

  const baseUrl = window.location.origin + window.location.pathname;
  document.getElementById("share-code-text").textContent = activeMember.id;
  document.getElementById("share-link-text").textContent = `${baseUrl}?ref=${encodeURIComponent(activeMember.id)}`;
  document.getElementById("promo-msg").value =
    `Switch to pure, breathable cotton with MothersTextiles! Join the Cotton Club using my referral code ${activeMember.id}.`;

  const tbody = document.getElementById("ledger-tbody");
  const memberLedger = state.ledger.filter((r) => r.member_id === activeMember.id);
  tbody.innerHTML = memberLedger.length
    ? memberLedger
        .slice(0, 20)
        .map(
          (row) => `
          <tr>
            <td>${escapeHTML(formatShortDate(row.created_at))}</td>
            <td>${escapeHTML(row.activity)}</td>
            <td><span class="cat-badge ${escapeHTML(row.cls)}">${escapeHTML(row.category)}</span></td>
            <td>${escapeHTML(row.base_label)}</td>
            <td class="text-right"><strong>+${formatINR(row.amount)}</strong></td>
          </tr>`
        )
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

document.querySelectorAll(".promote-product-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const product = btn.dataset.product;
    const code = state.currentMember ? state.currentMember.id : "MothersTextiles";
    const msg = `Check out pure ${product} from MothersTextiles! Join Cotton Club using code: ${code}`;
    try {
      await navigator.clipboard.writeText(msg);
      showToast(`Copied promo text for ${product}!`);
    } catch {
      showToast(`Promo ready for ${product}.`);
    }
  });
});

/* =========================================
   Join Modal (Real Supabase Auth Sign Up)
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

function generateMemberId(name) {
  const shortTag = name.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase() || "COT";
  return `MT-${shortTag}-${Math.floor(100 + Math.random() * 900)}`;
}

document.getElementById("join-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sb) return;

  const name = document.getElementById("join-name").value.trim();
  const phone = document.getElementById("join-phone").value.trim();
  const city = document.getElementById("join-city").value.trim();
  const email = document.getElementById("join-email").value.trim().toLowerCase();
  const password = document.getElementById("join-password").value;
  const sponsorCode = document.getElementById("join-sponsor").value.trim().toUpperCase();

  if (password.length < 6) {
    showToast("Password must be at least 6 characters.");
    return;
  }

  const { data: authData, error: authErr } = await sb.auth.signUp({
    email,
    password,
    options: {
      data: { name },
      emailRedirectTo: "https://motherstextiles-cotton-club.vercel.app/",
    },
  });

  if (authErr) {
    showToast(authErr.message || "Could not create account.");
    return;
  }

  if (authData.session && authData.user) {
    const newId = generateMemberId(name);
    const { error: insertErr } = await sb.from("members").insert({
      id: newId,
      user_id: authData.user.id,
      name,
      email,
      phone,
      city,
      sponsor_id: sponsorCode || null,
      volume: 0,
      assigned_rate: 0,
      payout_status: "Pending",
    });

    if (insertErr) {
      showToast("Account created, but profile setup failed: " + insertErr.message);
    } else {
      showToast(`Welcome to Cotton Club, ${name}! Your ID is ${newId}.`);
    }
    e.target.reset();
    closeJoinModal();
    await refreshSessionAndData();
    document.getElementById("dashboard").scrollIntoView({ behavior: "smooth" });
  } else {
    e.target.reset();
    closeJoinModal();
    showToast("Account created! Please check your email to verify, then Sign In.");
  }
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

userLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sb) return;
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

adminLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sb) return;
  const email = document.getElementById("admin-login-email").value.trim().toLowerCase();
  const password = document.getElementById("admin-login-pass").value;

  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    adminLoginError.textContent = error.message || "Invalid administrator credentials.";
    adminLoginError.hidden = false;
    return;
  }

  const { data: isAdmin } = await sb.rpc("check_is_admin");
  if (!isAdmin) {
    await sb.auth.signOut();
    adminLoginError.textContent = "This account does not have Administrator privileges.";
    adminLoginError.hidden = false;
    return;
  }

  e.target.reset();
  closeLoginModal();
  await refreshSessionAndData();
  showToast("Welcome back, Administrator!");
  document.getElementById("admin-panel").scrollIntoView({ behavior: "smooth" });
});

async function logout() {
  if (sb) await sb.auth.signOut();
  state.user = null;
  state.isAdmin = false;
  state.currentMember = null;
  state.members = [];
  state.salesLog = [];
  state.ledger = [];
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
   Admin Panel (Live Supabase Postgres Operations)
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

function renderAdminPanel() {
  if (!isAdminSession()) return;

  const totalMembers = state.members.length;
  const crossedCount = state.members.filter((m) => m.volume >= state.limit).length;
  const totalVolume = state.members.reduce((sum, m) => sum + (Number(m.volume) || 0), 0);
  const totalPayable = state.members.reduce((sum, m) => sum + calcMemberCommission(m), 0);

  document.getElementById("admin-kpi-members").textContent = totalMembers;
  document.getElementById("admin-kpi-active").textContent = `${crossedCount} crossed limit`;
  document.getElementById("admin-kpi-volume").textContent = formatINR(totalVolume);
  document.getElementById("admin-kpi-limit").textContent = formatINR(state.limit);
  document.getElementById("admin-kpi-rule-sub").textContent =
    `Default ${state.defaultRate}% • ${formatINR(state.refBonus)} / ref`;
  document.getElementById("admin-kpi-payable").textContent = formatINR(totalPayable);

  document.getElementById("admin-limit-input").value = state.limit;
  document.getElementById("admin-mode-input").value = state.mode;
  document.getElementById("admin-rate-input").value = state.defaultRate;
  document.getElementById("admin-ref-input").value = state.refBonus;
  document.getElementById("admin-l2-input").value = state.l2Bonus;

  fillMemberSelect(document.getElementById("admin-sale-member"), "Select member", false);
  fillMemberSelect(document.getElementById("admin-new-sponsor"), "None (Top-Level Root)", true);
  fillMemberSelect(document.getElementById("map-child-select"), "Select member", false);
  fillMemberSelect(document.getElementById("map-sponsor-select"), "None (Make Top-Level Root)", true);
  fillMemberSelect(document.getElementById("map-root-select"), "Auto (Top-Level Root)", true);

  const tbody = document.getElementById("admin-members-tbody");
  tbody.innerHTML = state.members.length
    ? state.members
        .map((m) => {
          const crossed = m.volume >= state.limit;
          const payable = calcMemberCommission(m);
          const isPaid = m.payout_status === "Paid";
          const l1Count = getDirectChildren(m.id).length;
          const l2Count = getL2Children(m.id).length;
          return `
            <tr>
              <td><code>${escapeHTML(m.id)}</code></td>
              <td><strong>${escapeHTML(m.name)}</strong><br /><small class="muted">${escapeHTML(m.city || "—")}</small></td>
              <td><strong>${formatINR(m.volume)}</strong></td>
              <td><span class="status-pill-sm ${crossed ? "ok" : "pending"}">${crossed ? "Limit Crossed" : "Below Limit"}</span></td>
              <td>
                <div class="admin-pct-wrap">
                  <input type="number" class="admin-pct-input" data-rate-input="${escapeHTML(m.id)}" value="${Number(m.assigned_rate)}" min="0" max="50" step="0.5" aria-label="Commission percent for ${escapeHTML(m.name)}" />
                  <button class="btn btn-outline btn-xs" data-admin-action="set-rate" data-id="${escapeHTML(m.id)}" type="button">Set %</button>
                </div>
              </td>
              <td>${l1Count} L1 / ${l2Count} L2</td>
              <td><strong>${formatINR(payable)}</strong></td>
              <td><span class="status-pill-sm ${isPaid ? "paid" : "pending"}">${escapeHTML(m.payout_status)}</span></td>
              <td class="text-right">
                <div class="table-actions">
                  <button class="btn btn-primary btn-xs" data-admin-action="toggle-pay" data-id="${escapeHTML(m.id)}" type="button">${isPaid ? "Reopen" : "Approve"}</button>
                  <button class="btn btn-danger-outline btn-xs" data-admin-action="remove" data-id="${escapeHTML(m.id)}" type="button">Remove</button>
                </div>
              </td>
            </tr>`;
        })
        .join("")
    : `<tr><td colspan="9" class="muted" style="text-align:center;">No members in Supabase yet. Add a member above or share your Join Club page.</td></tr>`;

  // Connection Map Tree View
  const adminOrgTree = document.getElementById("admin-org-tree");
  const rootSelect = document.getElementById("map-root-select");
  if (rootSelect && state.selectedTreeRootId) rootSelect.value = state.selectedTreeRootId;

  if (state.members.length === 0) {
    adminOrgTree.innerHTML = `<p class="muted" style="text-align:center;">No members in the connection map yet.</p>`;
  } else {
    const selectedRoot = state.selectedTreeRootId
      ? state.members.find((m) => m.id === state.selectedTreeRootId)
      : state.members.find((m) => !m.sponsor_id) || state.members[0];
    adminOrgTree.innerHTML = buildHierarchyTreeHTML(selectedRoot);
  }

  // Verified Sales Audit Log
  const salesLogBody = document.getElementById("admin-sales-log-tbody");
  salesLogBody.innerHTML = state.salesLog.length
    ? state.salesLog
        .map(
          (entry) => `
          <tr>
            <td>${escapeHTML(formatShortDate(entry.created_at))}</td>
            <td><strong>${escapeHTML(entry.member_name)}</strong><br /><small class="muted">${escapeHTML(entry.member_id)}</small></td>
            <td>${escapeHTML(entry.note)}</td>
            <td><span class="status-pill-sm ok">Admin</span></td>
            <td class="text-right"><strong>${formatINR(entry.amount)}</strong></td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted" style="text-align:center;">No verified sales recorded yet.</td></tr>`;
}

// Record Verified Sale (Admin Only — Enforced by Postgres RLS)
document.getElementById("admin-sale-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  const memberId = document.getElementById("admin-sale-member").value;
  const amount = Math.max(0, Number(document.getElementById("admin-sale-amount").value) || 0);
  const note = document.getElementById("admin-sale-note").value.trim() || "Verified Cotton Order";
  const member = state.members.find((m) => m.id === memberId);
  if (!member || amount <= 0) {
    showToast("Select a valid member and sale amount.");
    return;
  }

  const newVolume = Number(member.volume) + amount;
  const crossed = newVolume >= state.limit;
  const comm = crossed ? (amount * Number(member.assigned_rate)) / 100 : 0;

  const { error: updErr } = await sb.from("members").update({ volume: newVolume }).eq("id", member.id);
  if (updErr) {
    showToast("Error updating member volume: " + updErr.message);
    return;
  }

  await sb.from("sales_log").insert({
    member_id: member.id,
    member_name: member.name,
    note,
    amount,
    added_by: state.user.id,
  });

  await sb.from("ledger").insert({
    member_id: member.id,
    activity: `${note} (Admin Verified)`,
    category: "Sales Comm.",
    base_label: formatINR(amount),
    amount: comm,
    cls: "cat-sale",
  });

  e.target.reset();
  await refreshSessionAndData();
  showToast(`Recorded ${formatINR(amount)} verified sale for ${member.name}.`);
});

// Save Global Rules (Admin Only — Enforced by Postgres RLS)
document.getElementById("admin-rules-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  const limit_amount = Math.max(0, Number(document.getElementById("admin-limit-input").value) || 10000);
  const calc_mode = document.getElementById("admin-mode-input").value;
  const default_rate = Math.max(0, Math.min(50, Number(document.getElementById("admin-rate-input").value) || 0));
  const ref_bonus = Math.max(0, Number(document.getElementById("admin-ref-input").value) || 0);
  const l2_bonus = Math.max(0, Number(document.getElementById("admin-l2-input").value) || 0);

  const { error } = await sb
    .from("settings")
    .update({ limit_amount, calc_mode, default_rate, ref_bonus, l2_bonus, updated_at: new Date().toISOString() })
    .eq("id", 1);

  if (error) {
    showToast("Error saving rules: " + error.message);
    return;
  }

  await refreshSessionAndData();
  showToast("Global commission rules saved to Supabase!");
});

// Add Club Member Record (Admin Only)
document.getElementById("admin-add-member-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  const name = document.getElementById("admin-new-name").value.trim();
  const city = document.getElementById("admin-new-city").value.trim();
  const email = document.getElementById("admin-new-email").value.trim().toLowerCase();
  const rate = Math.max(0, Math.min(50, Number(document.getElementById("admin-new-rate").value) || 0));
  const sponsor_id = document.getElementById("admin-new-sponsor").value || null;
  const newId = generateMemberId(name);

  const { error } = await sb.from("members").insert({
    id: newId,
    name,
    email,
    city,
    sponsor_id,
    volume: 0,
    assigned_rate: rate,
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

// Connection Mapping Operation (Admin Only)
document.getElementById("admin-link-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isAdminSession()) return;

  const childId = document.getElementById("map-child-select").value;
  const newSponsorId = document.getElementById("map-sponsor-select").value || null;
  const member = state.members.find((m) => m.id === childId);
  if (!member) return;

  if (wouldCreateCycle(childId, newSponsorId)) {
    showToast("Invalid connection: cannot link a member under themselves or their own downline.");
    return;
  }

  const { error } = await sb.from("members").update({ sponsor_id: newSponsorId }).eq("id", childId);
  if (error) {
    showToast("Error updating connection: " + error.message);
    return;
  }

  await refreshSessionAndData();
  showToast(
    newSponsorId
      ? `Connected ${member.name} under ${newSponsorId}.`
      : `${member.name} is now a Top-Level Root sponsor.`
  );
});

document.getElementById("map-root-select").addEventListener("change", (e) => {
  state.selectedTreeRootId = e.target.value;
  renderAdminPanel();
});

// Member Directory Actions (Admin Only)
document.getElementById("admin-members-tbody").addEventListener("click", async (e) => {
  if (!isAdminSession()) return;
  const btn = e.target.closest("[data-admin-action]");
  if (!btn) return;
  const action = btn.dataset.adminAction;
  const id = btn.dataset.id;
  const member = state.members.find((m) => m.id === id);
  if (!member) return;

  if (action === "set-rate") {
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
  } else if (action === "remove") {
    const { error } = await sb.from("members").delete().eq("id", member.id);
    if (error) {
      showToast("Error removing member: " + error.message);
      return;
    }
    if (state.selectedTreeRootId === id) state.selectedTreeRootId = "";
    showToast(`Removed ${member.name}.`);
  }

  await refreshSessionAndData();
});

/* =========================================
   Boot App
   ========================================= */
document.getElementById("year").textContent = new Date().getFullYear();
refreshSessionAndData();
