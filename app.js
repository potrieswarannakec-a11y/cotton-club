/* MothersTextiles — Cotton Club Application Logic */

const TIERS = [
  { name: "Club Member", min: 0, rate: 0, refBonus: 250, l2Bonus: 0 },
  { name: "Cotton Advocate", min: 10000, rate: 5, refBonus: 500, l2Bonus: 150 },
  { name: "Loom Partner", min: 25000, rate: 8, refBonus: 750, l2Bonus: 250 },
  { name: "Weaver Leader", min: 50000, rate: 12, refBonus: 1000, l2Bonus: 400 },
  { name: "Heritage Ambassador", min: 100000, rate: 15, refBonus: 1500, l2Bonus: 600 },
];

const formatINR = (num) => "₹" + Math.round(num).toLocaleString("en-IN");

function getTierForVolume(volume) {
  let matched = TIERS[0];
  for (const tier of TIERS) {
    if (volume >= tier.min) matched = tier;
  }
  return matched;
}

/* =========================================
   State (persisted lightly in localStorage)
   ========================================= */
const DEMO_ADMIN = {
  email: "admin@motherstextiles.com",
  password: "admin123",
  name: "Cotton Club Administrator",
};

const DEFAULT_STATE = {
  session: null, // null | { role: 'user'|'admin', id: string, name: string }
  memberName: "Demo Member",
  memberId: "MT-CC-2026",
  city: "Coimbatore",
  limit: 10000,
  mode: "total", // 'total' | 'excess'
  volume: 28500,
  customRate: 8,
  customRefBonus: 750,
  customL2Bonus: 250,
  members: [
    {
      id: "MT-CC-2026",
      name: "Demo Member",
      email: "member@motherstextiles.com",
      password: "cotton123",
      city: "Coimbatore",
      sponsorId: null,
      volume: 28500,
      assignedRate: 8,
      referralsCount: 4,
      l2Count: 2,
      payoutStatus: "Pending",
    },
    {
      id: "MT-KAV-104",
      name: "Kavitha Nair",
      email: "kavitha@example.com",
      password: "cotton123",
      city: "Madurai",
      sponsorId: "MT-CC-2026",
      volume: 12500,
      assignedRate: 5,
      referralsCount: 1,
      l2Count: 0,
      payoutStatus: "Pending",
    },
    {
      id: "MT-RAM-208",
      name: "Ramesh Kumar",
      email: "ramesh@example.com",
      password: "cotton123",
      city: "Coimbatore",
      sponsorId: "MT-CC-2026",
      volume: 16200,
      assignedRate: 6,
      referralsCount: 1,
      l2Count: 0,
      payoutStatus: "Paid",
    },
    {
      id: "MT-PRI-312",
      name: "Priya Sundaram",
      email: "priya@example.com",
      password: "cotton123",
      city: "Erode",
      sponsorId: "MT-KAV-104",
      volume: 7400,
      assignedRate: 5,
      referralsCount: 0,
      l2Count: 0,
      payoutStatus: "Pending",
    },
    {
      id: "MT-SUR-419",
      name: "Suresh Babu",
      email: "suresh@example.com",
      password: "cotton123",
      city: "Salem",
      sponsorId: "MT-RAM-208",
      volume: 52000,
      assignedRate: 12,
      referralsCount: 0,
      l2Count: 0,
      payoutStatus: "Pending",
    },
  ],
  referrals: [
    { name: "Kavitha Nair", level: 1, volume: 12500, city: "Madurai", date: "Dec 18" },
    { name: "Ramesh Kumar", level: 1, volume: 16200, city: "Coimbatore", date: "Dec 20" },
    { name: "Priya Sundaram", level: 1, volume: 10800, city: "Erode", date: "Dec 22" },
    { name: "Suresh Babu", level: 1, volume: 14000, city: "Salem", date: "Dec 26" },
    { name: "Deepa Lakshmi", level: 2, volume: 11200, city: "Trichy", date: "Dec 24" },
    { name: "Arjun Menon", level: 2, volume: 9500, city: "Palakkad", date: "Dec 27" },
  ],
  ledger: [
    { memberId: "MT-CC-2026", date: "Dec 27", activity: "Level 2 Team Bonus — Arjun Menon", category: "Team Bonus", base: "Active L2", amount: 250, cls: "cat-team" },
    { memberId: "MT-CC-2026", date: "Dec 26", activity: "Referral Bonus — Suresh Babu", category: "Referral", base: "₹14,000 order", amount: 750, cls: "cat-ref" },
    { memberId: "MT-CC-2026", date: "Dec 25", activity: "Handloom Cotton Sarees Bulk Order", category: "Sales Comm.", base: "₹12,500", amount: 1000, cls: "cat-sale" },
    { memberId: "MT-CC-2026", date: "Dec 22", activity: "Referral Bonus — Priya Sundaram", category: "Referral", base: "₹10,800 order", amount: 750, cls: "cat-ref" },
    { memberId: "MT-CC-2026", date: "Dec 19", activity: "Organic Cotton Bedsheets Set", category: "Sales Comm.", base: "₹16,000", amount: 1280, cls: "cat-sale" },
  ],
  salesLog: [
    { date: "Dec 26", memberId: "MT-SUR-419", memberName: "Suresh Babu", note: "Wholesale Combed Cotton Shirts", amount: 22000, addedBy: "Admin" },
    { date: "Dec 25", memberId: "MT-CC-2026", memberName: "Demo Member", note: "Handloom Cotton Sarees Bulk Order", amount: 12500, addedBy: "Admin" },
    { date: "Dec 22", memberId: "MT-RAM-208", memberName: "Ramesh Kumar", note: "Pure Cotton Towels & Linens", amount: 16200, addedBy: "Admin" },
    { date: "Dec 19", memberId: "MT-CC-2026", memberName: "Demo Member", note: "Organic Cotton Bedsheets Set", amount: 16000, addedBy: "Admin" },
  ],
};

let state = loadState();

function loadState() {
  try {
    const saved = localStorage.getItem("mt_cotton_club_state");
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        ...structuredClone(DEFAULT_STATE),
        ...parsed,
        members: Array.isArray(parsed.members) && parsed.members.length ? parsed.members : structuredClone(DEFAULT_STATE.members),
        salesLog: Array.isArray(parsed.salesLog) ? parsed.salesLog : structuredClone(DEFAULT_STATE.salesLog),
      };
    }
  } catch {
    // ignore storage errors
  }
  return structuredClone(DEFAULT_STATE);
}

function saveState() {
  try {
    localStorage.setItem("mt_cotton_club_state", JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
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
  splashScreen.classList.add("fade-out");
  document.body.classList.remove("loading-active");
  if (splashVideo) {
    setTimeout(() => splashVideo.pause(), 550);
  }
}

function playSplash() {
  splashDismissed = false;
  document.body.classList.add("loading-active");
  splashScreen.classList.remove("fade-out");
  if (splashProgress) splashProgress.style.width = "0%";

  clearTimeout(splashFallbackTimer);
  // Fallback in case autoplay is restricted or video duration is unusual
  splashFallbackTimer = setTimeout(dismissSplash, 9000);

  if (splashVideo) {
    splashVideo.currentTime = 0;
    const playPromise = splashVideo.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        // Autoplay blocked: animate bar briefly and still let user click Enter Site
        if (splashProgress) splashProgress.style.width = "40%";
      });
    }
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
    // Graceful fallback if video fails to load
    splashFallbackTimer = setTimeout(dismissSplash, 1500);
  });
}

if (skipSplashBtn) skipSplashBtn.addEventListener("click", dismissSplash);

// Replay intro buttons
["replay-intro-btn", "mobile-replay-btn", "footer-replay-btn"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener("click", playSplash);
});

// Start initial splash fallback timer
splashFallbackTimer = setTimeout(dismissSplash, 9000);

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
  }, 3000);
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
  mobileNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      mobileNav.hidden = true;
      mobileMenuBtn.setAttribute("aria-expanded", "false");
    });
  });
}

/* =========================================
   Interactive Commission Calculator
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
  const volume = Number(calcVolume.value) || 0;
  const limit = Math.max(0, Number(calcLimit.value) || 0);
  const mode = calcMode.value;
  const referrals = Number(calcReferrals.value) || 0;
  const l2Count = Number(calcL2Count.value) || 0;

  const tier = getTierForVolume(volume);

  if (autoTierToggle.checked) {
    calcRate.value = tier.rate;
    calcRefBonus.value = tier.refBonus;
    calcL2Override.value = tier.l2Bonus;
  }

  const rate = Number(calcRate.value) || 0;
  const refBonus = Number(calcRefBonus.value) || 0;
  const l2Bonus = Number(calcL2Override.value) || 0;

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

  // Update status banner & progress
  const badge = document.getElementById("calc-status-badge");
  const tierName = document.getElementById("calc-tier-name");
  const progText = document.getElementById("calc-progress-text");
  const progFill = document.getElementById("calc-progress-fill");

  tierName.textContent = tier.name;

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

  // Breakdown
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

[
  calcVolume,
  calcLimit,
  calcMode,
  calcRate,
  calcRefBonus,
  calcReferrals,
  calcL2Count,
  calcL2Override,
  autoTierToggle,
].forEach((el) => {
  if (!el) return;
  el.addEventListener("input", (e) => {
    if (e.target === calcRate || e.target === calcRefBonus || e.target === calcL2Override) {
      autoTierToggle.checked = false;
    }
    updateCalculator();
  });
});

document.getElementById("reset-calc-btn").addEventListener("click", () => {
  calcVolume.value = 30000;
  calcLimit.value = 10000;
  calcMode.value = "total";
  calcReferrals.value = 6;
  calcL2Count.value = 4;
  autoTierToggle.checked = true;
  updateCalculator();
  showToast("Calculator reset to default Cotton Club rules.");
});

document.getElementById("apply-to-plan-btn").addEventListener("click", () => {
  state.limit = Math.max(0, Number(calcLimit.value) || 10000);
  state.mode = calcMode.value;
  state.customRate = Number(calcRate.value) || 0;
  state.customRefBonus = Number(calcRefBonus.value) || 0;
  state.customL2Bonus = Number(calcL2Override.value) || 0;
  saveState();
  renderDashboard();
  document.getElementById("hero-limit-display").textContent = formatINR(state.limit);
  document.getElementById("hero-ref-display").textContent = `${formatINR(state.customRefBonus)}+`;
  document.getElementById("dashboard").scrollIntoView({ behavior: "smooth" });
  showToast("Updated Member Portal with your custom commission rules!");
});

/* =========================================
   Member Dashboard Rendering & Simulation
   ========================================= */
function getMemberRate(member) {
  if (member && typeof member.assignedRate === "number") return member.assignedRate;
  return state.customRate;
}

function buildHierarchyTreeHTML(rootMember) {
  if (!rootMember) {
    return `<p class="muted" style="text-align:center;">No referral tree data available yet.</p>`;
  }

  const l1Members = state.members.filter((m) => m.sponsorId === rootMember.id);

  const l1Html = l1Members.length
    ? `<div class="tree-stem"></div>
       <div class="tree-children ${l1Members.length === 1 ? "single" : ""}">
         ${l1Members
           .map((l1) => {
             const l2Members = state.members.filter((m) => m.sponsorId === l1.id);
             const l2Html = l2Members.length
               ? `<div class="tree-stem"></div>
                  <div class="tree-children ${l2Members.length === 1 ? "single" : ""}">
                    ${l2Members
                      .map(
                        (l2) => `
                        <div class="tree-branch">
                          <div class="tree-node l2">
                            <span class="tree-role">Level 2</span>
                            <div class="tree-name">${l2.name}</div>
                            <div class="tree-sub">${l2.id} &bull; ${l2.city}</div>
                            <div class="tree-stats">${formatINR(l2.volume)} &bull; ${getMemberRate(l2)}%</div>
                          </div>
                        </div>`
                      )
                      .join("")}
                  </div>`
               : "";

             return `
               <div class="tree-branch">
                 <div class="tree-node l1">
                   <span class="tree-role">Level 1</span>
                   <div class="tree-name">${l1.name}</div>
                   <div class="tree-sub">${l1.id} &bull; ${l1.city}</div>
                   <div class="tree-stats">${formatINR(l1.volume)} &bull; ${getMemberRate(l1)}%</div>
                 </div>
                 ${l2Html}
               </div>`;
           })
           .join("")}
       </div>`
    : `<p class="muted" style="margin-top:0.85rem;font-size:0.82rem;">No direct referrals linked under this member yet.</p>`;

  return `
    <div class="tree-chart">
      <div class="tree-node root">
        <span class="tree-role">Sponsor Root</span>
        <div class="tree-name">${rootMember.name}</div>
        <div class="tree-sub">${rootMember.id} &bull; ${rootMember.city}</div>
        <div class="tree-stats">${formatINR(rootMember.volume)} &bull; ${getMemberRate(rootMember)}% (Admin Assigned)</div>
      </div>
      ${l1Html}
    </div>`;
}

function renderDashboard() {
  const activeMember = state.members.find((m) => m.id === state.memberId) || state.members[0];
  const memberVol = activeMember ? activeMember.volume : state.volume;
  const tier = getTierForVolume(memberVol);
  const limitCrossed = memberVol >= state.limit;
  const activeRate = getMemberRate(activeMember);
  const activeRefBonus = state.customRefBonus ?? tier.refBonus;
  const activeL2Bonus = state.customL2Bonus ?? tier.l2Bonus;

  const eligibleVol = limitCrossed
    ? state.mode === "excess"
      ? Math.max(0, memberVol - state.limit)
      : memberVol
    : 0;

  const l1Members = activeMember ? state.members.filter((m) => m.sponsorId === activeMember.id) : [];
  const l2Members = activeMember
    ? state.members.filter((m) => l1Members.some((l1) => l1.id === m.sponsorId))
    : [];

  const salesComm = (eligibleVol * activeRate) / 100;
  const refComm = l1Members.length * activeRefBonus;
  const teamComm = l2Members.length * activeL2Bonus;
  const totalComm = salesComm + refComm + teamComm;

  // Profile
  const initials = (activeMember ? activeMember.name : state.memberName)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  document.getElementById("dash-avatar").textContent = initials || "MT";
  document.getElementById("dash-member-name").textContent = activeMember ? activeMember.name : state.memberName;
  document.getElementById("dash-member-id").textContent = activeMember ? activeMember.id : state.memberId;
  document.getElementById("dash-tier-badge").textContent = tier.name;

  // KPIs
  document.getElementById("kpi-volume").textContent = formatINR(memberVol);
  document.getElementById("kpi-limit-note").textContent = limitCrossed
    ? `Crossed ${formatINR(state.limit)} limit`
    : `${formatINR(state.limit - memberVol)} to unlock limit`;
  document.getElementById("kpi-referrals").textContent = l1Members.length;
  document.getElementById("kpi-ref-foot").textContent = `${l2Members.length} Level 2 team members`;
  document.getElementById("kpi-rate").textContent = `${activeRate}%`;
  document.getElementById("kpi-sales-amt").textContent = `${formatINR(salesComm)} (Assigned by Admin)`;
  document.getElementById("kpi-total").textContent = formatINR(totalComm);

  // Share codes
  const memberIdStr = activeMember ? activeMember.id : state.memberId;
  document.getElementById("share-code-text").textContent = memberIdStr;
  document.getElementById("share-link-text").textContent =
    `https://motherstextiles.com/cotton-club?ref=${memberIdStr}`;
  document.getElementById("promo-msg").value =
    `Switch to pure, breathable cotton with MothersTextiles! Join the Cotton Club to enjoy natural handloom textiles and earn commissions when you promote cotton. Use my referral code ${memberIdStr} to get started.`;

  // Ledger table (filtered to active member's verified records)
  const tbody = document.getElementById("ledger-tbody");
  const memberLedger = state.ledger.filter((r) => !r.memberId || r.memberId === memberIdStr);
  tbody.innerHTML = memberLedger.length
    ? memberLedger
        .slice(0, 8)
        .map(
          (row) => `
          <tr>
            <td>${row.date}</td>
            <td>${row.activity}</td>
            <td><span class="cat-badge ${row.cls}">${row.category}</span></td>
            <td>${row.base}</td>
            <td class="text-right"><strong>+${formatINR(row.amount)}</strong></td>
          </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted" style="text-align:center;">No verified sales recorded yet. Only MothersTextiles Admin can add sales data.</td></tr>`;

  // Hierarchical Referral Tree inside Member Portal
  const tree = document.getElementById("network-tree");
  tree.innerHTML = buildHierarchyTreeHTML(activeMember);
}

// Sales data & referrals can ONLY be recorded by Admin.
const SAMPLE_NAMES = ["Meena Devi", "Karthik Raja", "Sangeetha P.", "Vijay Anand", "Nithya S.", "Bala Murugan"];
const SAMPLE_CITIES = ["Coimbatore", "Tiruppur", "Erode", "Madurai", "Chennai", "Salem"];

/* =========================================
   Dashboard Tabs
   ========================================= */
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-selected", String(b === btn));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.hidden = panel.id !== `tab-${target}`;
      panel.classList.toggle("active", panel.id === `tab-${target}`);
    });
  });
});

/* =========================================
   Copy to Clipboard Helpers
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
    const msg = `Check out pure ${product} from MothersTextiles! Promote natural cotton and earn with Cotton Club. Join using my code: ${state.memberId}`;
    try {
      await navigator.clipboard.writeText(msg);
      showToast(`Copied promo text for ${product}!`);
    } catch {
      showToast(`Promo ready: Use code ${state.memberId}`);
    }
  });
});

/* =========================================
   Join Modal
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

document.getElementById("join-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("join-name").value.trim();
  const city = document.getElementById("join-city").value.trim();
  const email = document.getElementById("join-email").value.trim();
  const password = document.getElementById("join-password").value;
  if (!name) return;

  document.getElementById("join-form").reset();
  const shortTag = name.replace(/[^a-zA-Z]/g, "").slice(0, 3).toUpperCase() || "COT";
  const randNum = Math.floor(100 + Math.random() * 900);
  const newId = `MT-${shortTag}-${randNum}`;

  const sponsorCode = document.getElementById("join-sponsor").value.trim().toUpperCase();
  const validSponsor = state.members.find((m) => m.id.toUpperCase() === sponsorCode);

  state.members.unshift({
    id: newId,
    name,
    email: email || `${newId.toLowerCase()}@example.com`,
    password: password || "cotton123",
    city: city || "Coimbatore",
    sponsorId: validSponsor ? validSponsor.id : state.members[0]?.id || null,
    volume: 0,
    assignedRate: state.customRate,
    referralsCount: 0,
    l2Count: 0,
    payoutStatus: "Pending",
  });

  state.memberName = name;
  state.city = city || "Coimbatore";
  state.memberId = newId;
  state.session = { role: "user", id: newId, name };
  saveState();
  applyAuthUI();
  renderDashboard();
  renderAdminPanel();
  closeJoinModal();
  showToast(`Welcome to Cotton Club, ${name}! Logged in as Member (${newId}).`);
  document.getElementById("dashboard").scrollIntoView({ behavior: "smooth" });
});

/* =========================================
   Role-Based Login Modal & Auth Controller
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

// Member Login Submit
userLoginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const identifier = document.getElementById("user-login-id").value.trim().toLowerCase();
  const pass = document.getElementById("user-login-pass").value;

  const found = state.members.find(
    (m) => m.id.toLowerCase() === identifier || (m.email && m.email.toLowerCase() === identifier)
  );

  if (!found || found.password !== pass) {
    userLoginError.textContent = "Invalid Member ID/Email or password. Try member@motherstextiles.com / cotton123.";
    userLoginError.hidden = false;
    return;
  }

  state.session = { role: "user", id: found.id, name: found.name };
  state.memberName = found.name;
  state.memberId = found.id;
  state.city = found.city;
  state.volume = found.volume;
  saveState();
  applyAuthUI();
  renderDashboard();
  closeLoginModal();
  showToast(`Signed in as Member: ${found.name}`);
  document.getElementById("dashboard").scrollIntoView({ behavior: "smooth" });
});

// Admin Login Submit
adminLoginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const email = document.getElementById("admin-login-email").value.trim().toLowerCase();
  const pass = document.getElementById("admin-login-pass").value;

  if (email !== DEMO_ADMIN.email || pass !== DEMO_ADMIN.password) {
    adminLoginError.textContent = "Invalid administrator credentials. Demo: admin@motherstextiles.com / admin123.";
    adminLoginError.hidden = false;
    return;
  }

  state.session = { role: "admin", id: "ADMIN", name: DEMO_ADMIN.name };
  saveState();
  applyAuthUI();
  renderAdminPanel();
  closeLoginModal();
  showToast("Welcome back, Administrator!");
  document.getElementById("admin-panel").scrollIntoView({ behavior: "smooth" });
});

function logout() {
  state.session = null;
  saveState();
  applyAuthUI();
  showToast("You have been logged out.");
}

document.getElementById("logout-btn").addEventListener("click", logout);
document.getElementById("admin-logout-btn").addEventListener("click", logout);

document.getElementById("goto-portal-btn").addEventListener("click", () => {
  if (state.session?.role === "admin") {
    document.getElementById("admin-panel").scrollIntoView({ behavior: "smooth" });
  } else {
    document.getElementById("dashboard").scrollIntoView({ behavior: "smooth" });
  }
});

function applyAuthUI() {
  const guestActions = document.getElementById("auth-guest-actions");
  const sessionActions = document.getElementById("auth-session-actions");
  const rolePill = document.getElementById("session-role-pill");
  const gotoBtn = document.getElementById("goto-portal-btn");
  const adminSection = document.getElementById("admin-panel");
  const accessBanner = document.getElementById("member-access-banner");

  if (!state.session) {
    guestActions.hidden = false;
    sessionActions.hidden = true;
    adminSection.hidden = true;
    accessBanner.hidden = false;
    return;
  }

  guestActions.hidden = true;
  sessionActions.hidden = false;
  accessBanner.hidden = true;

  if (state.session.role === "admin") {
    rolePill.textContent = "Admin";
    rolePill.className = "role-pill admin";
    gotoBtn.textContent = "Admin Panel";
    adminSection.hidden = false;
  } else {
    rolePill.textContent = "Member";
    rolePill.className = "role-pill";
    gotoBtn.textContent = "My Portal";
    adminSection.hidden = true;
  }
}

/* =========================================
   Admin Panel Rendering & Management Actions
   ========================================= */
function calcMemberCommission(member) {
  const crossed = member.volume >= state.limit;
  const eligible = crossed
    ? state.mode === "excess"
      ? Math.max(0, member.volume - state.limit)
      : member.volume
    : 0;
  const rate = getMemberRate(member);
  const salesComm = (eligible * rate) / 100;
  const l1Count = state.members.filter((m) => m.sponsorId === member.id).length;
  const l2Count = state.members.filter((m) =>
    state.members.some((l1) => l1.sponsorId === member.id && m.sponsorId === l1.id)
  ).length;
  const refComm = l1Count * state.customRefBonus;
  const l2Comm = l2Count * state.customL2Bonus;
  return salesComm + refComm + l2Comm;
}

function renderAdminPanel() {
  const tbody = document.getElementById("admin-members-tbody");
  if (!tbody) return;

  const totalMembers = state.members.length;
  const crossedCount = state.members.filter((m) => m.volume >= state.limit).length;
  const totalVolume = state.members.reduce((sum, m) => sum + (m.volume || 0), 0);
  const totalPayable = state.members.reduce((sum, m) => sum + calcMemberCommission(m), 0);

  document.getElementById("admin-kpi-members").textContent = totalMembers;
  document.getElementById("admin-kpi-active").textContent = `${crossedCount} crossed limit`;
  document.getElementById("admin-kpi-volume").textContent = formatINR(totalVolume);
  document.getElementById("admin-kpi-limit").textContent = formatINR(state.limit);
  document.getElementById("admin-kpi-rule-sub").textContent =
    `${state.customRate}% comm. • ${formatINR(state.customRefBonus)} / ref`;
  document.getElementById("admin-kpi-payable").textContent = formatINR(totalPayable);

  // Sync rule inputs
  document.getElementById("admin-limit-input").value = state.limit;
  document.getElementById("admin-mode-input").value = state.mode;
  document.getElementById("admin-rate-input").value = state.customRate;
  document.getElementById("admin-ref-input").value = state.customRefBonus;
  document.getElementById("admin-l2-input").value = state.customL2Bonus;

  // Populate Admin Sale Member selector
  const saleMemberSelect = document.getElementById("admin-sale-member");
  if (saleMemberSelect) {
    const prevVal = saleMemberSelect.value;
    saleMemberSelect.innerHTML = state.members
      .map((m) => `<option value="${m.id}">${m.name} (${m.id})</option>`)
      .join("");
    if (prevVal && state.members.some((m) => m.id === prevVal)) {
      saleMemberSelect.value = prevVal;
    }
  }

  // Verified Sales Audit Log
  const salesLogBody = document.getElementById("admin-sales-log-tbody");
  if (salesLogBody) {
    salesLogBody.innerHTML = state.salesLog.length
      ? state.salesLog
          .slice(0, 12)
          .map(
            (entry) => `
            <tr>
              <td>${entry.date}</td>
              <td><strong>${entry.memberName}</strong><br /><small class="muted">${entry.memberId}</small></td>
              <td>${entry.note}</td>
              <td><span class="status-pill-sm ok">${entry.addedBy}</span></td>
              <td class="text-right"><strong>${formatINR(entry.amount)}</strong></td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="5" class="muted" style="text-align:center;">No verified sales recorded yet.</td></tr>`;
  }

  // Render Admin Organization Referral Tree
  const adminOrgTree = document.getElementById("admin-org-tree");
  if (adminOrgTree) {
    const rootMember = state.members.find((m) => !m.sponsorId) || state.members[0];
    adminOrgTree.innerHTML = buildHierarchyTreeHTML(rootMember);
  }

  tbody.innerHTML = state.members
    .map((m) => {
      const crossed = m.volume >= state.limit;
      const payable = calcMemberCommission(m);
      const isPaid = m.payoutStatus === "Paid";
      const memberRate = getMemberRate(m);
      const l1Count = state.members.filter((x) => x.sponsorId === m.id).length;
      const l2Count = state.members.filter((x) =>
        state.members.some((l1) => l1.sponsorId === m.id && x.sponsorId === l1.id)
      ).length;
      return `
        <tr>
          <td><code>${m.id}</code></td>
          <td><strong>${m.name}</strong><br /><small class="muted">${m.city}</small></td>
          <td><strong>${formatINR(m.volume)}</strong></td>
          <td><span class="status-pill-sm ${crossed ? "ok" : "pending"}">${crossed ? "Limit Crossed" : "Below Limit"}</span></td>
          <td>
            <div class="admin-pct-wrap">
              <input type="number" class="admin-pct-input" data-rate-input="${m.id}" value="${memberRate}" min="0" max="50" step="0.5" aria-label="Commission percent for ${m.name}" />
              <button class="btn btn-outline btn-xs" data-admin-action="set-rate" data-id="${m.id}" type="button">Set %</button>
            </div>
          </td>
          <td>${l1Count} L1 / ${l2Count} L2</td>
          <td><strong>${formatINR(payable)}</strong></td>
          <td><span class="status-pill-sm ${isPaid ? "paid" : "pending"}">${m.payoutStatus}</span></td>
          <td class="text-right">
            <div class="table-actions">
              <button class="btn btn-outline btn-xs" data-admin-action="add-sale" data-id="${m.id}" type="button">+₹5k</button>
              <button class="btn btn-primary btn-xs" data-admin-action="toggle-pay" data-id="${m.id}" type="button">${isPaid ? "Reopen" : "Approve"}</button>
              <button class="btn btn-danger-outline btn-xs" data-admin-action="remove" data-id="${m.id}" type="button">Remove</button>
            </div>
          </td>
        </tr>`;
    })
    .join("");
}

function recordAdminSale(memberId, amount, note) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member || amount <= 0) return;

  const todayLabel = new Date().toLocaleDateString("en-IN", { month: "short", day: "numeric" });
  member.volume += amount;
  if (member.id === state.memberId) state.volume = member.volume;

  const crossed = member.volume >= state.limit;
  const comm = crossed ? (amount * state.customRate) / 100 : 0;

  state.salesLog.unshift({
    date: todayLabel,
    memberId: member.id,
    memberName: member.name,
    note,
    amount,
    addedBy: "Admin",
  });

  state.ledger.unshift({
    memberId: member.id,
    date: todayLabel,
    activity: `${note} (Admin Verified)`,
    category: "Sales Comm.",
    base: formatINR(amount),
    amount: comm,
    cls: "cat-sale",
  });

  saveState();
  renderDashboard();
  renderAdminPanel();
  showToast(`Admin recorded ${formatINR(amount)} sale for ${member.name}.`);
}

document.getElementById("admin-sale-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (state.session?.role !== "admin") {
    showToast("Only Administrators can add sales data.");
    return;
  }
  const memberId = document.getElementById("admin-sale-member").value;
  const amount = Math.max(0, Number(document.getElementById("admin-sale-amount").value) || 0);
  const note = document.getElementById("admin-sale-note").value.trim() || "Verified Cotton Order";
  recordAdminSale(memberId, amount, note);
  e.target.reset();
});

document.getElementById("admin-rules-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (state.session?.role !== "admin") {
    showToast("Only Administrators can edit commission rules.");
    return;
  }
  state.limit = Math.max(0, Number(document.getElementById("admin-limit-input").value) || 10000);
  state.mode = document.getElementById("admin-mode-input").value;
  state.customRate = Math.max(0, Number(document.getElementById("admin-rate-input").value) || 0);
  state.customRefBonus = Math.max(0, Number(document.getElementById("admin-ref-input").value) || 0);
  state.customL2Bonus = Math.max(0, Number(document.getElementById("admin-l2-input").value) || 0);
  saveState();
  document.getElementById("hero-limit-display").textContent = formatINR(state.limit);
  document.getElementById("hero-ref-display").textContent = `${formatINR(state.customRefBonus)}+`;
  renderDashboard();
  renderAdminPanel();
  showToast("Global Cotton Club commission rules updated by Admin!");
});

document.getElementById("admin-members-tbody").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-admin-action]");
  if (!btn) return;
  const action = btn.dataset.adminAction;
  const id = btn.dataset.id;
  const member = state.members.find((m) => m.id === id);
  if (!member) return;

  if (action === "add-sale") {
    recordAdminSale(member.id, 5000, "Quick Admin Verified Sale");
    return;
  } else if (action === "set-rate") {
    if (state.session?.role !== "admin") {
      showToast("Only Administrators can assign commission percentages.");
      return;
    }
    const input = document.querySelector(`[data-rate-input="${member.id}"]`);
    const newRate = Math.max(0, Math.min(50, Number(input?.value) || 0));
    member.assignedRate = newRate;
    showToast(`Admin assigned ${newRate}% commission to ${member.name}.`);
  } else if (action === "toggle-pay") {
    member.payoutStatus = member.payoutStatus === "Paid" ? "Pending" : "Paid";
    showToast(`${member.name} payout marked as ${member.payoutStatus}.`);
  } else if (action === "remove") {
    if (state.members.length <= 1) {
      showToast("At least one member must remain in the club.");
      return;
    }
    state.members = state.members.filter((m) => m.id !== id);
    showToast(`Removed ${member.name} from the directory.`);
  }
  saveState();
  renderDashboard();
  renderAdminPanel();
});

document.getElementById("admin-add-member-btn").addEventListener("click", () => {
  const name = SAMPLE_NAMES[Math.floor(Math.random() * SAMPLE_NAMES.length)];
  const city = SAMPLE_CITIES[Math.floor(Math.random() * SAMPLE_CITIES.length)];
  const id = `MT-${name.slice(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
  const rootSponsor = state.members[0]?.id || null;
  state.members.unshift({
    id,
    name,
    email: `${id.toLowerCase()}@example.com`,
    password: "cotton123",
    city,
    sponsorId: rootSponsor,
    volume: 10000,
    assignedRate: state.customRate,
    referralsCount: 0,
    l2Count: 0,
    payoutStatus: "Pending",
  });
  saveState();
  renderAdminPanel();
  showToast(`Added member ${name} (${id}) to Cotton Club.`);
});

/* =========================================
   Initial Render
   ========================================= */
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("hero-limit-display").textContent = formatINR(state.limit);
document.getElementById("hero-ref-display").textContent = `${formatINR(state.customRefBonus)}+`;
updateCalculator();
applyAuthUI();
renderDashboard();
renderAdminPanel();
