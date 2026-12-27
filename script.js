// ==========================================
// Подключение Supabase
// ==========================================

const SUPABASE_URL = "https://gkiubbqxtjqlwznnlpha.supabase.co";
const SUPABASE_KEY = "sb_publishable_DKMFTlZT44iXzZFX45VCBA_PWjWhqZA";

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let lastCalculation = null;
let currentUser = null;
let currentRole = "guest";


// ==========================================
// Утилиты модалок
// ==========================================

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


// ==========================================
// Работа с услугами
// ==========================================

const serviceToKey = {
    "Лазерная резка": "laser",
    "Гибка металла": "bending",
    "Электроэрозионная обработка": "erosion",
    "Токарная обработка": "turning",
    "Фрезерная обработка": "milling"
};

document.querySelectorAll(".select-service").forEach(button => {
    button.addEventListener("click", () => {
        const service = button.dataset.service;
        const key = serviceToKey[service];

        const calcSelect = document.getElementById("calcService");
        if (calcSelect && key) calcSelect.value = key;

        const calcSection = document.getElementById("calculator");
        if (calcSection) calcSection.scrollIntoView({ behavior: "smooth" });
    });
});


// ==========================================
// Калькулятор
// ==========================================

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

const calculateButton = document.getElementById("calculateButton");
if (calculateButton) {
    calculateButton.addEventListener("click", calculateCost);
}

function calculateCost() {
    const service = document.getElementById("calcService").value;
    const material = document.getElementById("calcMaterial").value;
    const quantity = Number(document.getElementById("calcQuantity").value);
    const length = Number(document.getElementById("calcLength").value);
    const width = Number(document.getElementById("calcWidth").value);
    const thickness = Number(document.getElementById("calcThickness").value);
    const result = document.getElementById("calculationResult");
    const orderButton = document.getElementById("orderFromCalculator");

    if (
        !Number.isInteger(quantity) ||
        quantity < 1 || quantity > 10000 ||
        !Number.isFinite(length) || !Number.isFinite(width) || !Number.isFinite(thickness) ||
        length < 1 || width < 1 || thickness < 1 ||
        length > 10000 || width > 10000 || thickness > 500
    ) {
        result.className = "calculation-result";
        result.textContent = "Проверьте введённые значения. Все параметры должны быть положительными числами.";
        lastCalculation = null;
        orderButton.disabled = true;
        return;
    }

    const area = (length * width) / 1000000;
    const basePrice = servicePrices[service];
    const materialCoefficient = materialPrices[material];
    const thicknessCoefficient = 1 + thickness * 0.08;

    const pricePerDetail = basePrice * materialCoefficient * thicknessCoefficient * (1 + area);
    const totalPrice = Math.round(pricePerDetail * quantity);

    lastCalculation = {
        service: service,
        material: material,
        quantity: quantity,
        totalPrice: totalPrice
    };

    result.className = "calculation-result success";
    result.innerHTML = `
        <div>Предварительная стоимость:</div>
        <strong>${totalPrice.toLocaleString("ru-RU")} ₽</strong>
        <p>Услуга: ${serviceNames[service]}</p>
        <p>Материал: ${materialNames[material]}</p>
        <p>Количество деталей: ${quantity} шт.</p>
        <p style="font-size:12px;margin-top:12px;">
            Расчёт является ориентировочным и не является
            коммерческим предложением.
        </p>
    `;

    orderButton.disabled = false;
}

const orderFromCalcButton = document.getElementById("orderFromCalculator");
if (orderFromCalcButton) {
    orderFromCalcButton.addEventListener("click", () => {
        if (!lastCalculation) return;

        if (currentRole === "guest") {
            openLoginModal();
            return;
        }

        document.getElementById("orderService").value = serviceNames[lastCalculation.service];
        document.getElementById("orderQuantity").value = lastCalculation.quantity;
        document.getElementById("orderComment").value =
            `Предварительный расчёт: ${lastCalculation.totalPrice} руб. Материал: ${materialNames[lastCalculation.material]}.`;
        document.getElementById("order").scrollIntoView({ behavior: "smooth" });
    });
}


// ==========================================
// Авторизация и роли
// ==========================================

async function signUp(email, password) {
    const { error } = await db.auth.signUp({ email, password });
    const msg = document.getElementById("registerMessage");
    msg.textContent = error ? error.message : "Аккаунт создан. Теперь войдите.";

    if (!error) {
        document.getElementById("registerEmail").value = "";
        document.getElementById("registerPassword").value = "";
        setTimeout(() => {
            openLoginModal();
        }, 1200);
    }
}

async function signIn(email, password) {
    const { error } = await db.auth.signInWithPassword({ email, password });
    const msg = document.getElementById("loginMessage");
    if (error) { msg.textContent = error.message; return; }
    msg.textContent = "";
    closeAuthModals();
    await refreshUserState();
}

async function signOut() {
    await db.auth.signOut();
    currentUser = null;
    currentRole = "guest";
    await refreshUserState();
}

async function loadRole(userId) {
    const { data, error } = await db
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .single();
    if (error || !data) return "client";
    return data.role || "client";
}

async function refreshUserState() {
    const { data: { user } } = await db.auth.getUser();
    currentUser = user || null;

    if (user) {
        currentRole = await loadRole(user.id);
    } else {
        currentRole = "guest";
    }

    updateUI();
    await renderOrders();
    await renderReviews();
    await renderWorks();
    await renderAdminPanel();
}

function updateUI() {
    const isGuest = currentRole === "guest";
    const isAdmin = currentRole === "admin";

    const userInfo = document.getElementById("userInfo");
    const openLoginBtn = document.getElementById("openLoginBtn");
    const userEmail = document.getElementById("userEmail");
    const orderForm = document.getElementById("orderForm");
    const orderNotice = document.getElementById("orderAuthNotice");
    const reviewForm = document.getElementById("reviewForm");
    const reviewNotice = document.getElementById("reviewAuthNotice");
    const adminPanel = document.getElementById("admin-panel");

    if (!isGuest) {
        if (userInfo) userInfo.style.display = "flex";
        if (openLoginBtn) openLoginBtn.style.display = "none";
        if (userEmail) userEmail.textContent = currentUser.email;
    } else {
        if (userInfo) userInfo.style.display = "none";
        if (openLoginBtn) openLoginBtn.style.display = "inline-block";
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
        if (!email || !password) return;
        signIn(email, password);
    });
}

const registerBtn = document.getElementById("registerBtn");
if (registerBtn) {
    registerBtn.addEventListener("click", () => {
        const email = document.getElementById("registerEmail").value.trim();
        const password = document.getElementById("registerPassword").value;
        if (!email || !password) return;
        signUp(email, password);
    });
}

document.getElementById("openRegisterBtn")?.addEventListener("click", openRegisterModal);
document.getElementById("openLoginBtnFromRegister")?.addEventListener("click", openLoginModal);

const logoutBtn = document.getElementById("logoutBtn");
if (logoutBtn) {
    logoutBtn.addEventListener("click", signOut);
}

const openLoginBtn = document.getElementById("openLoginBtn");
if (openLoginBtn) {
    openLoginBtn.addEventListener("click", openLoginModal);
}

const closeLoginBtn = document.getElementById("closeLoginBtn");
if (closeLoginBtn) {
    closeLoginBtn.addEventListener("click", closeAuthModals);
}

const closeRegisterBtn = document.getElementById("closeRegisterBtn");
if (closeRegisterBtn) {
    closeRegisterBtn.addEventListener("click", closeAuthModals);
}


// ==========================================
// Оформление заявки
// ==========================================

const orderForm = document.getElementById("orderForm");

if (orderForm) {
    orderForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (currentRole === "guest") {
            openLoginModal();
            return;
        }

        const name = document.getElementById("orderName").value.trim();
        const contact = document.getElementById("orderContact").value.trim();
        const service = document.getElementById("orderService").value;
        const quantity = Number(document.getElementById("orderQuantity").value);
        const comment = document.getElementById("orderComment").value.trim();
        const message = document.getElementById("orderMessage");

        if (!name || !contact || !service || !Number.isInteger(quantity) ||
            quantity < 1 || quantity > 10000) {
            message.textContent = "Проверьте правильность заполнения формы.";
            return;
        }

        const { error } = await db.from("orders").insert({
            user_id: currentUser.id,
            service_name: service,
            quantity: quantity,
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


// ==========================================
// Отображение заявок (мои)
// ==========================================

async function renderOrders() {
    const container = document.getElementById("ordersList");
    if (!container) return;

    if (currentRole === "guest") {
        container.textContent = "Войдите, чтобы увидеть свои заявки.";
        return;
    }

    const { data: orders, error } = await db
        .from("orders")
        .select("*")
        .eq("user_id", currentUser.id)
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

    orders.forEach(order => {
        container.appendChild(buildOrderCard(order, false));
    });
}

function buildOrderCard(order, isAdmin) {
    const card = document.createElement("div");
    card.className = "order-card" + (isAdmin ? " admin" : "");

    const title = document.createElement("h3");
    title.textContent = "Заявка №" + order.id;
    card.appendChild(title);

    const date = document.createElement("p");
    date.textContent = "Дата: " + new Date(order.created_at).toLocaleString("ru-RU");
    card.appendChild(date);

    const service = document.createElement("p");
    service.textContent = "Услуга: " + order.service_name;
    card.appendChild(service);

    const qty = document.createElement("p");
    qty.textContent = "Количество: " + order.quantity + " шт.";
    card.appendChild(qty);

    const comment = document.createElement("p");
    comment.textContent = "Комментарий: " + (order.comment || "Не указан");
    card.appendChild(comment);

    if (isAdmin) {
        const statusWrap = document.createElement("div");
        statusWrap.className = "admin-order-status";

        const select = document.createElement("select");
        ["Новая заявка", "В работе", "Выполнена", "Отменена"].forEach(s => {
            const opt = document.createElement("option");
            opt.value = s;
            opt.textContent = s;
            if (s === order.status) opt.selected = true;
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
                .eq("id", order.id);

            select.disabled = false;

            if (error) {
                statusMsg.textContent = "Ошибка: " + error.message;
                statusMsg.className = "admin-status-msg error";
                return;
            }

            statusMsg.textContent = "Статус сохранён: " + select.value;
            statusMsg.className = "admin-status-msg saved";

            order.status = select.value;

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
        delBtn.addEventListener("click", () => deleteOrder(order.id));
        actions.appendChild(delBtn);

        card.appendChild(actions);
    } else {
        const status = document.createElement("span");
        status.className = "order-status";
        status.textContent = order.status;
        card.appendChild(status);

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Удалить заявку";
        deleteButton.addEventListener("click", () => deleteOrder(order.id));
        card.appendChild(deleteButton);
    }

    return card;
}

async function deleteOrder(id) {
    const confirmed = confirm("Вы действительно хотите удалить заявку?");
    if (!confirmed) return;

    const { error } = await db.from("orders").delete().eq("id", id);
    if (error) {
        alert("Не удалось удалить заявку: " + error.message);
        return;
    }
    await renderOrders();
    await renderAdminPanel();
}


// ==========================================
// Админ-панель
// ==========================================

async function renderAdminPanel() {
    const panel = document.getElementById("admin-panel");
    if (!panel) return;

    if (currentRole !== "admin") {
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

    orders.forEach(order => {
        container.appendChild(buildOrderCard(order, true));
    });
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

    reviews.forEach(review => {
        const card = document.createElement("div");
        card.className = "review-card admin";

        const title = document.createElement("h3");
        title.textContent = review.name;
        card.appendChild(title);

        const rating = document.createElement("div");
        rating.className = "review-rating";
        rating.textContent = "★".repeat(review.rating) + "☆".repeat(5 - review.rating);
        card.appendChild(rating);

        const text = document.createElement("p");
        text.textContent = review.text;
        card.appendChild(text);

        const footer = document.createElement("div");
        footer.className = "admin-review-footer";

        const date = document.createElement("small");
        date.className = "review-date";
        date.textContent = new Date(review.created_at).toLocaleDateString("ru-RU");
        footer.appendChild(date);

        const del = document.createElement("button");
        del.className = "admin-del-review-btn";
        del.textContent = "Удалить отзыв";
        del.addEventListener("click", async () => {
            if (!confirm("Удалить отзыв?")) return;
            const { error } = await db.from("reviews").delete().eq("id", review.id);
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


// ==========================================
// Отзывы
// ==========================================

const reviewForm = document.getElementById("reviewForm");

if (reviewForm) {
    reviewForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (currentRole === "guest") {
            openLoginModal();
            return;
        }

        const name = document.getElementById("reviewName").value.trim();
        const rating = Number(document.getElementById("reviewRating").value);
        const text = document.getElementById("reviewText").value.trim();

        if (!name || !text) return;

        const { error } = await db.from("reviews").insert({
            user_id: currentUser.id,
            name: name,
            rating: rating,
            text: text
        });

        if (error) {
            alert("Не удалось сохранить отзыв: " + error.message);
            return;
        }

        event.target.reset();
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

    reviews.forEach(review => {
        const card = document.createElement("div");
        card.className = "review-card";

        const title = document.createElement("h3");
        title.textContent = review.name;
        card.appendChild(title);

        const rating = document.createElement("div");
        rating.className = "review-rating";
        rating.textContent = "★".repeat(review.rating) + "☆".repeat(5 - review.rating);
        card.appendChild(rating);

        const paragraph = document.createElement("p");
        paragraph.textContent = review.text;
        card.appendChild(paragraph);

        const date = document.createElement("small");
        date.className = "review-date";
        date.textContent = new Date(review.created_at).toLocaleDateString("ru-RU");
        card.appendChild(date);

        container.appendChild(card);
    });
}


// ==========================================
// Портфолио (works) — загрузка из БД
// ==========================================

let currentFilter = "all";

function applyFilter(category) {
    currentFilter = category;
    document.querySelectorAll("#worksGrid img").forEach(image => {
        const imageCategory = image.dataset.category;
        if (category === "all" || imageCategory === category) {
            image.classList.remove("hidden");
        } else {
            image.classList.add("hidden");
        }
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

    works.forEach(work => {
        const img = document.createElement("img");
        img.src = work.image_url;
        img.alt = work.title;
        img.dataset.category = work.category;
        img.addEventListener("click", () => {
            const images = [...document.querySelectorAll("#worksGrid img")];
            currentIndex = images.indexOf(img);
            showImage(currentIndex);
            box.classList.add("active");
        });
        container.appendChild(img);
    });

    applyFilter(currentFilter);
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

    works.forEach(work => {
        const card = document.createElement("div");
        card.className = "work-admin-card";

        const img = document.createElement("img");
        img.src = work.image_url;
        img.alt = work.title;
        card.appendChild(img);

        const title = document.createElement("p");
        title.textContent = work.title + " (" + work.category + ")";
        card.appendChild(title);

        const del = document.createElement("button");
        del.textContent = "Удалить";
        del.addEventListener("click", async () => {
            if (!confirm("Удалить работу?")) return;

            // Достаём имя файла из URL
            const fileName = work.image_url.split("/").pop();

            const { error } = await db.from("works").delete().eq("id", work.id);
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
    addWorkForm.addEventListener("submit", async event => {
        event.preventDefault();

        const title = document.getElementById("workTitle").value.trim();
        const category = document.getElementById("workCategory").value;
        const fileInput = document.getElementById("workFile");
        const file = fileInput.files[0];

        if (!title || !file) return;

        // 1. Генерируем уникальное имя файла
        const fileName = Date.now() + "_" + file.name.replace(/\s+/g, "_");

        // 2. Загружаем в bucket works
        const { error: uploadError } = await db.storage
            .from("works")
            .upload(fileName, file);

        if (uploadError) {
            alert("Не удалось загрузить картинку: " + uploadError.message);
            return;
        }

        // 3. Получаем публичную ссылку
        const { data: urlData } = db.storage
            .from("works")
            .getPublicUrl(fileName);

        const imageUrl = urlData.publicUrl;

        // 4. Пишем в таблицу works
        const { error: insertError } = await db.from("works").insert({
            title: title,
            category: category,
            image_url: imageUrl
        });

        if (insertError) {
            alert("Не удалось сохранить работу: " + insertError.message);
            return;
        }

        addWorkForm.reset();
        await renderAdminWorks();
        await renderWorks();
    });
}

// ==========================================
// Фильтрация и галерея
// ==========================================

const filterButtons = document.querySelectorAll(".filter-button");

filterButtons.forEach(button => {
    button.addEventListener("click", () => {
        const category = button.dataset.filter;
        filterButtons.forEach(item => item.classList.remove("active"));
        button.classList.add("active");
        applyFilter(category);
    });
});

const box = document.getElementById("lightbox");
const imgBox = document.getElementById("lightboxImg");
let currentIndex = 0;

function getVisibleImages() {
    return [...document.querySelectorAll("#worksGrid img")]
        .filter(image => !image.classList.contains("hidden"));
}

function showImage(index) {
    const images = getVisibleImages();
    if (images.length === 0) return;
    currentIndex = (index + images.length) % images.length;
    imgBox.src = images[currentIndex].src;
    imgBox.alt = images[currentIndex].alt;
}

function closeGallery() {
    box.classList.remove("active");
}

document.getElementById("lightboxClose").addEventListener("click", closeGallery);
document.getElementById("lightboxNext").addEventListener("click", () => showImage(currentIndex + 1));
document.getElementById("lightboxPrev").addEventListener("click", () => showImage(currentIndex - 1));

box.addEventListener("click", event => {
    if (event.target === box) closeGallery();
});

document.addEventListener("keydown", event => {
    if (!box.classList.contains("active")) return;
    if (event.key === "Escape") closeGallery();
    if (event.key === "ArrowRight") showImage(currentIndex + 1);
    if (event.key === "ArrowLeft") showImage(currentIndex - 1);
});


// ==========================================
// Запуск
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
    await refreshUserState();
});