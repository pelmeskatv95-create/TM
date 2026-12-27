const SUPABASE_URL = "https://gkiubbqxtjqlwznnlpha.supabase.co";
const SUPABASE_KEY = "sb_publishable_DKMFTlZT44iXzZFX45VCBA_PWjWhqZA";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let lastCalc = null;
let user = null;
let role = "guest";

const serviceKeys = {
    "Лазерная резка": "laser",
    "Гибка металла": "bending",
    "Электроэрозионная обработка": "erosion",
    "Токарная обработка": "turning",
    "Фрезерная обработка": "milling"
};

const servicePrices = {
    laser: 500,
    bending: 700,
    turning: 1000,
    milling: 1200,
    erosion: 1500
};

const materialPrices = {
    steel: 1,
    aluminum: 1.2,
    stainless: 1.5,
    copper: 1.7
};

const serviceNames = {
    laser: "Лазерная резка",
    bending: "Гибка металла",
    turning: "Токарная обработка",
    milling: "Фрезерная обработка",
    erosion: "Электроэрозионная обработка"
};

const materialNames = {
    steel: "Сталь",
    aluminum: "Алюминий",
    stainless: "Нержавеющая сталь",
    copper: "Медь"
};

function openLoginModal() {
    document.getElementById("loginScreen").style.display = "flex";
    document.getElementById("registerScreen").style.display = "none";
}

function openRegisterModal() {
    document.getElementById("registerScreen").style.display = "flex";
    document.getElementById("loginScreen").style.display = "none";
}

function closeAuthModals() {
    document.getElementById("loginScreen").style.display = "none";
    document.getElementById("registerScreen").style.display = "none";
}

window.openLoginModal = openLoginModal;

document.querySelectorAll(".select-service").forEach(btn => {
    btn.addEventListener("click", () => {
        const name = btn.dataset.service;
        const key = serviceKeys[name];

        const calcSel = document.getElementById("calcService");
        if (calcSel && key) calcSel.value = key;

        const calcSection = document.getElementById("calculator");
        if (calcSection) calcSection.scrollIntoView({ behavior: "smooth" });
    });
});

const calcBtn = document.getElementById("calculateButton");
if (calcBtn) calcBtn.addEventListener("click", calculateCost);

function calculateCost() {
    const service = document.getElementById("calcService").value;
    const material = document.getElementById("calcMaterial").value;

    const qty = Number(document.getElementById("calcQuantity").value);
    const len = Number(document.getElementById("calcLength").value);
    const wid = Number(document.getElementById("calcWidth").value);
    const thick = Number(document.getElementById("calcThickness").value);

    const result = document.getElementById("calculationResult");
    const orderBtn = document.getElementById("orderFromCalculator");

    if (
        !Number.isInteger(qty) || qty < 1 || qty > 10000 ||
        !Number.isFinite(len) || !Number.isFinite(wid) || !Number.isFinite(thick) ||
        len < 1 || wid < 1 || thick < 1 ||
        len > 10000 || wid > 10000 || thick > 500
    ) {
        result.className = "calculation-result";
        result.textContent = "Проверьте введённые значения. Все параметры должны быть положительными числами.";
        lastCalc = null;
        orderBtn.disabled = true;
        return;
    }

    const area = (len * wid) / 1000000;
    const base = servicePrices[service];
    const mCoef = materialPrices[material];
    const tCoef = 1 + thick * 0.08;

    const total = Math.round(base * mCoef * tCoef * (1 + area) * qty);

    lastCalc = { service, material, qty, total };

    result.className = "calculation-result success";
    result.innerHTML = `
        <div>Предварительная стоимость:</div>
        <strong>${total.toLocaleString("ru-RU")} ₽</strong>
        <p>Услуга: ${serviceNames[service]}</p>
        <p>Материал: ${materialNames[material]}</p>
        <p>Количество деталей: ${qty} шт.</p>
        <p style="font-size:12px;margin-top:12px;">
            Расчёт является ориентировочным и не является
            коммерческим предложением.
        </p>
    `;

    orderBtn.disabled = false;
}

const orderFromCalcBtn = document.getElementById("orderFromCalculator");
if (orderFromCalcBtn) {
    orderFromCalcBtn.addEventListener("click", () => {
        if (!lastCalc) return;

        if (role === "guest") {
            openLoginModal();
            return;
        }

        document.getElementById("orderService").value = serviceNames[lastCalc.service];
        document.getElementById("orderQuantity").value = lastCalc.qty;
        document.getElementById("orderComment").value =
            `Предварительный расчёт: ${lastCalc.total} руб. Материал: ${materialNames[lastCalc.material]}.`;

        document.getElementById("order").scrollIntoView({ behavior: "smooth" });
    });
}

async function signUp(email, password) {
    const { error } = await db.auth.signUp({ email, password });
    const msg = document.getElementById("registerMessage");

    msg.textContent = error ? error.message : "Аккаунт создан. Теперь войдите.";

    if (!error) {
        document.getElementById("registerEmail").value = "";
        document.getElementById("registerPassword").value = "";

        setTimeout(() => openLoginModal(), 1200);
    }
}

async function signIn(email, password) {
    const { error } = await db.auth.signInWithPassword({ email, password });
    const msg = document.getElementById("loginMessage");

    if (error) {
        msg.textContent = error.message;
        return;
    }

    msg.textContent = "";
    closeAuthModals();
    await refreshState();
}

async function signOut() {
    await db.auth.signOut();
    user = null;
    role = "guest";
    await refreshState();
}

async function loadRole(id) {
    const { data, error } = await db
        .from("profiles")
        .select("role")
        .eq("id", id)
        .single();

    if (error || !data) return "client";
    return data.role || "client";
}

async function refreshState() {
    const { data } = await db.auth.getUser();
    user = data.user || null;

    role = user ? await loadRole(user.id) : "guest";

    updateUI();
    await renderOrders();
    await renderReviews();
    await renderWorks();
    await renderAdminPanel();
}

function updateUI() {
    const isGuest = role === "guest";
    const isAdmin = role === "admin";

    const userInfo = document.getElementById("userInfo");
    const loginBtn = document.getElementById("openLoginBtn");
    const emailSpan = document.getElementById("userEmail");

    const orderForm = document.getElementById("orderForm");
    const orderNotice = document.getElementById("orderAuthNotice");
    const reviewForm = document.getElementById("reviewForm");
    const reviewNotice = document.getElementById("reviewAuthNotice");
    const adminPanel = document.getElementById("admin-panel");

    if (!isGuest) {
        if (userInfo) userInfo.style.display = "flex";
        if (loginBtn) loginBtn.style.display = "none";
        if (emailSpan) emailSpan.textContent = user.email;
    } else {
        if (userInfo) userInfo.style.display = "none";
        if (loginBtn) loginBtn.style.display = "inline-block";
    }

    if (orderForm) orderForm.style.display = isGuest ? "none" : "block";
    if (orderNotice) orderNotice.style.display = isGuest ? "block" : "none";

    if (reviewForm) reviewForm.style.display = isGuest ? "none" : "block";
    if (reviewNotice) reviewNotice.style.display = isGuest ? "block" : "none";

    if (adminPanel) adminPanel.style.display = isAdmin ? "block" : "none";
}

const loginBtn = document.getElementById("loginBtn");
if (loginBtn) {
    loginBtn.addEventListener("click", () => {
        const email = document.getElementById("loginEmail").value.trim();
        const password = document.getElementById("loginPassword").value;
        if (email && password) signIn(email, password);
    });
}

const registerBtn = document.getElementById("registerBtn");
if (registerBtn) {
    registerBtn.addEventListener("click", () => {
        const email = document.getElementById("registerEmail").value.trim();
        const password = document.getElementById("registerPassword").value;
        if (email && password) signUp(email, password);
    });
}

document.getElementById("openRegisterBtn")?.addEventListener("click", openRegisterModal);
document.getElementById("openLoginBtnFromRegister")?.addEventListener("click", openLoginModal);

document.getElementById("logoutBtn")?.addEventListener("click", signOut);
document.getElementById("openLoginBtn")?.addEventListener("click", openLoginModal);
document.getElementById("closeLoginBtn")?.addEventListener("click", closeAuthModals);
document.getElementById("closeRegisterBtn")?.addEventListener("click", closeAuthModals);

const orderForm = document.getElementById("orderForm");

if (orderForm) {
    orderForm.addEventListener("submit", async e => {
        e.preventDefault();

        if (role === "guest") {
            openLoginModal();
            return;
        }

        const name = document.getElementById("orderName").value.trim();
        const contact = document.getElementById("orderContact").value.trim();
        const service = document.getElementById("orderService").value;
        const qty = Number(document.getElementById("orderQuantity").value);
        const comment = document.getElementById("orderComment").value.trim();
        const message = document.getElementById("orderMessage");

        if (!name || !contact || !service || !Number.isInteger(qty) || qty < 1 || qty > 10000) {
            message.textContent = "Проверьте правильность заполнения формы.";
            return;
        }

        const { error } = await db.from("orders").insert({
            user_id: user.id,
            service_name: service,
            quantity: qty,
            comment: `Имя: ${name}. Контакт: ${contact}. ${comment}`
        });

        if (error) {
            message.textContent = "Не удалось сохранить заявку: " + error.message;
            return;
        }

        message.textContent = "Заявка успешно сохранена!";
        orderForm.reset();
        document.getElementById("orderQuantity").value = 1;

        await renderOrders();
        await renderAdminPanel();

        document.getElementById("my-orders").scrollIntoView({ behavior: "smooth" });
    });
}

async function renderOrders() {
    const container = document.getElementById("ordersList");
    if (!container) return;

    if (role === "guest") {
        container.textContent = "Войдите, чтобы увидеть свои заявки.";
        return;
    }

    const { data: orders, error } = await db
        .from("orders")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

    if (error) {
        container.textContent = "Ошибка загрузки заявок.";
        return;
    }

    container.innerHTML = "";

    if (!orders || orders.length === 0) {
        container.textContent = "Заявок пока нет.";
        return;
    }

    orders.forEach(o => container.appendChild(orderCard(o, false)));
}

function orderCard(o, adminView) {
    const card = document.createElement("div");
    card.className = "order-card" + (adminView ? " admin" : "");

    const title = document.createElement("h3");
    title.textContent = "Заявка №" + o.id;
    card.appendChild(title);

    const date = document.createElement("p");
    date.textContent = "Дата: " + new Date(o.created_at).toLocaleString("ru-RU");
    card.appendChild(date);

    const service = document.createElement("p");
    service.textContent = "Услуга: " + o.service_name;
    card.appendChild(service);

    const qty = document.createElement("p");
    qty.textContent = "Количество: " + o.quantity + " шт.";
    card.appendChild(qty);

    const comment = document.createElement("p");
    comment.textContent = "Комментарий: " + (o.comment || "Не указан");
    card.appendChild(comment);

    if (adminView) {
        const statusWrap = document.createElement("div");
        statusWrap.className = "admin-order-status";

        const select = document.createElement("select");
        ["Новая заявка", "В работе", "Выполнена", "Отменена"].forEach(s => {
            const opt = document.createElement("option");
            opt.value = s;
            opt.textContent = s;
            if (s === o.status) opt.selected = true;
            select.appendChild(opt);
        });

        const statusMsg = document.createElement("span");
        statusMsg.className = "admin-status-msg";

        select.addEventListener("change", async () => {
            select.disabled = true;
            statusMsg.textContent = "Сохранение...";
            statusMsg.className = "admin-status-msg saving";

            const { error } = await db
                .from("orders")
                .update({ status: select.value })
                .eq("id", o.id);

            select.disabled = false;

            if (error) {
                statusMsg.textContent = "Ошибка: " + error.message;
                statusMsg.className = "admin-status-msg error";
                return;
            }

            statusMsg.textContent = "Статус сохранён: " + select.value;
            statusMsg.className = "admin-status-msg saved";
            o.status = select.value;

            setTimeout(() => {
                if (statusMsg) statusMsg.textContent = "";
            }, 2500);
        });

        statusWrap.appendChild(select);
        statusWrap.appendChild(statusMsg);
        card.appendChild(statusWrap);

        const actions = document.createElement("div");
        actions.className = "admin-order-actions";

        const delBtn = document.createElement("button");
        delBtn.textContent = "Удалить";
        delBtn.addEventListener("click", () => deleteOrder(o.id));
        actions.appendChild(delBtn);

        card.appendChild(actions);
    } else {
        const status = document.createElement("span");
        status.className = "order-status";
        status.textContent = o.status;
        card.appendChild(status);

        const del = document.createElement("button");
        del.textContent = "Удалить заявку";
        del.addEventListener("click", () => deleteOrder(o.id));
        card.appendChild(del);
    }

    return card;
}

async function deleteOrder(id) {
    if (!confirm("Вы действительно хотите удалить заявку?")) return;

    const { error } = await db.from("orders").delete().eq("id", id);
    if (error) {
        alert("Не удалось удалить заявку: " + error.message);
        return;
    }

    await renderOrders();
    await renderAdminPanel();
}

async function renderAdminPanel() {
    const panel = document.getElementById("admin-panel");
    if (!panel) return;

    if (role !== "admin") {
        panel.style.display = "none";
        return;
    }

    panel.style.display = "block";

    await renderAdminOrders();
    await renderAdminReviews();
    await renderAdminWorks();
}

async function renderAdminOrders() {
    const container = document.getElementById("adminOrdersList");
    if (!container) return;

    const { data: orders, error } = await db
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        container.textContent = "Ошибка загрузки заявок.";
        return;
    }

    container.innerHTML = "";

    if (!orders || orders.length === 0) {
        container.textContent = "Заявок нет.";
        return;
    }

    orders.forEach(o => container.appendChild(orderCard(o, true)));
}

async function renderAdminReviews() {
    const container = document.getElementById("adminReviewsList");
    if (!container) return;

    const { data: reviews, error } = await db
        .from("reviews")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        container.textContent = "Ошибка загрузки отзывов.";
        return;
    }

    container.innerHTML = "";

    if (!reviews || reviews.length === 0) {
        container.textContent = "Отзывов нет.";
        return;
    }

    reviews.forEach(r => {
        const card = document.createElement("div");
        card.className = "review-card admin";

        const title = document.createElement("h3");
        title.textContent = r.name;
        card.appendChild(title);

        const rating = document.createElement("div");
        rating.className = "review-rating";
        rating.textContent = "★".repeat(r.rating) + "☆".repeat(5 - r.rating);
        card.appendChild(rating);

        const text = document.createElement("p");
        text.textContent = r.text;
        card.appendChild(text);

        const footer = document.createElement("div");
        footer.className = "admin-review-footer";

        const date = document.createElement("small");
        date.className = "review-date";
        date.textContent = new Date(r.created_at).toLocaleDateString("ru-RU");
        footer.appendChild(date);

        const del = document.createElement("button");
        del.className = "admin-del-review-btn";
        del.textContent = "Удалить отзыв";
        del.addEventListener("click", async () => {
            if (!confirm("Удалить отзыв?")) return;

            const { error } = await db.from("reviews").delete().eq("id", r.id);
            if (error) {
                alert("Ошибка: " + error.message);
                return;
            }

            await renderAdminReviews();
            await renderReviews();
        });
        footer.appendChild(del);

        card.appendChild(footer);
        container.appendChild(card);
    });
}

const reviewForm = document.getElementById("reviewForm");

if (reviewForm) {
    reviewForm.addEventListener("submit", async e => {
        e.preventDefault();

        if (role === "guest") {
            openLoginModal();
            return;
        }

        const name = document.getElementById("reviewName").value.trim();
        const rating = Number(document.getElementById("reviewRating").value);
        const text = document.getElementById("reviewText").value.trim();

        if (!name || !text) return;

        const { error } = await db.from("reviews").insert({
            user_id: user.id,
            name,
            rating,
            text
        });

        if (error) {
            alert("Не удалось сохранить отзыв: " + error.message);
            return;
        }

        e.target.reset();
        await renderReviews();
        await renderAdminReviews();
        alert("Отзыв успешно добавлен!");
    });
}

async function renderReviews() {
    const container = document.getElementById("reviewsList");
    if (!container) return;

    const { data: reviews, error } = await db
        .from("reviews")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        container.textContent = "Ошибка загрузки отзывов.";
        return;
    }

    container.innerHTML = "";

    if (!reviews || reviews.length === 0) {
        container.textContent = "Пока отзывов нет. Вы можете оставить первый отзыв.";
        return;
    }

    reviews.forEach(r => {
        const card = document.createElement("div");
        card.className = "review-card";

        const title = document.createElement("h3");
        title.textContent = r.name;
        card.appendChild(title);

        const rating = document.createElement("div");
        rating.className = "review-rating";
        rating.textContent = "★".repeat(r.rating) + "☆".repeat(5 - r.rating);
        card.appendChild(rating);

        const p = document.createElement("p");
        p.textContent = r.text;
        card.appendChild(p);

        const date = document.createElement("small");
        date.className = "review-date";
        date.textContent = new Date(r.created_at).toLocaleDateString("ru-RU");
        card.appendChild(date);

        container.appendChild(card);
    });
}

let filterNow = "all";

function applyFilter(category) {
    filterNow = category;

    document.querySelectorAll("#worksGrid img").forEach(img => {
        const cat = img.dataset.category;
        const show = category === "all" || cat === category;

        img.classList.toggle("hidden", !show);
    });
}

async function renderWorks() {
    const container = document.getElementById("worksGrid");
    if (!container) return;

    const { data: works, error } = await db
        .from("works")
        .select("*")
        .order("id", { ascending: true });

    if (error) {
        container.textContent = "Ошибка загрузки работ.";
        return;
    }

    container.innerHTML = "";

    if (!works || works.length === 0) {
        container.textContent = "Работ пока нет.";
        return;
    }

    works.forEach(w => {
        const img = document.createElement("img");
        img.src = w.image_url;
        img.alt = w.title;
        img.dataset.category = w.category;

        img.addEventListener("click", () => {
            const imgs = [...document.querySelectorAll("#worksGrid img")];
            currentIndex = imgs.indexOf(img);
            showImage(currentIndex);
            box.classList.add("active");
        });

        container.appendChild(img);
    });

    applyFilter(filterNow);
}

async function renderAdminWorks() {
    const container = document.getElementById("adminWorksList");
    if (!container) return;

    const { data: works, error } = await db
        .from("works")
        .select("*")
        .order("id", { ascending: true });

    if (error) {
        container.textContent = "Ошибка загрузки работ.";
        return;
    }

    container.innerHTML = "";

    if (!works || works.length === 0) {
        container.textContent = "Работ нет.";
        return;
    }

    works.forEach(w => {
        const card = document.createElement("div");
        card.className = "work-admin-card";

        const img = document.createElement("img");
        img.src = w.image_url;
        img.alt = w.title;
        card.appendChild(img);

        const p = document.createElement("p");
        p.textContent = w.title + " (" + w.category + ")";
        card.appendChild(p);

        const del = document.createElement("button");
        del.textContent = "Удалить";

        del.addEventListener("click", async () => {
            if (!confirm("Удалить работу?")) return;

            const fileName = w.image_url.split("/").pop();

            const { error } = await db.from("works").delete().eq("id", w.id);
            if (error) {
                alert("Ошибка: " + error.message);
                return;
            }

            await db.storage.from("works").remove([fileName]);

            await renderAdminWorks();
            await renderWorks();
        });

        card.appendChild(del);
        container.appendChild(card);
    });
}

const addWorkForm = document.getElementById("addWorkForm");

if (addWorkForm) {
    addWorkForm.addEventListener("submit", async e => {
        e.preventDefault();

        const title = document.getElementById("workTitle").value.trim();
        const category = document.getElementById("workCategory").value;
        const file = document.getElementById("workFile").files[0];

        if (!title || !file) return;

        const fileName = Date.now() + "_" + file.name.replace(/\s+/g, "_");

        const { error: upErr } = await db.storage
            .from("works")
            .upload(fileName, file);

        if (upErr) {
            alert("Не удалось загрузить картинку: " + upErr.message);
            return;
        }

        const { data: urlData } = db.storage
            .from("works")
            .getPublicUrl(fileName);

        const { error: insErr } = await db.from("works").insert({
            title,
            category,
            image_url: urlData.publicUrl
        });

        if (insErr) {
            alert("Не удалось сохранить работу: " + insErr.message);
            return;
        }

        addWorkForm.reset();
        await renderAdminWorks();
        await renderWorks();
    });
}

document.querySelectorAll(".filter-button").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".filter-button").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        applyFilter(btn.dataset.filter);
    });
});

const box = document.getElementById("lightbox");
const imgBox = document.getElementById("lightboxImg");
let currentIndex = 0;

function visibleImages() {
    return [...document.querySelectorAll("#worksGrid img")]
        .filter(i => !i.classList.contains("hidden"));
}

function showImage(index) {
    const imgs = visibleImages();
    if (imgs.length === 0) return;

    currentIndex = (index + imgs.length) % imgs.length;
    imgBox.src = imgs[currentIndex].src;
    imgBox.alt = imgs[currentIndex].alt;
}

function closeGallery() {
    box.classList.remove("active");
}

document.getElementById("lightboxClose").addEventListener("click", closeGallery);
document.getElementById("lightboxNext").addEventListener("click", () => showImage(currentIndex + 1));
document.getElementById("lightboxPrev").addEventListener("click", () => showImage(currentIndex - 1));

box.addEventListener("click", e => {
    if (e.target === box) closeGallery();
});

document.addEventListener("keydown", e => {
    if (!box.classList.contains("active")) return;

    if (e.key === "Escape") closeGallery();
    if (e.key === "ArrowRight") showImage(currentIndex + 1);
    if (e.key === "ArrowLeft") showImage(currentIndex - 1);
});

document.addEventListener("DOMContentLoaded", async () => {
    await refreshState();
});