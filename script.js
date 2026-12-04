
// ===================================
// DEVOPS NOTES VAULT
// ===================================

// Database name
const DATABASE_NAME = "DevOpsNotesDB";

// Object store name
const STORE_NAME = "notes";

let database;
let selectedCategory = "All";
let savedNotes = [];

// Get HTML element using its ID
function getElement(id) {
    return document.getElementById(id);
}


// ===================================
// 1. CONNECT TO INDEXEDDB
// ===================================

function openDatabase() {

    return new Promise((resolve, reject) => {

        const request = indexedDB.open(
            DATABASE_NAME,
            1
        );

        // Create storage when database is first created
        request.onupgradeneeded = () => {

            const db = request.result;

            db.createObjectStore(
                STORE_NAME,
                { keyPath: "id" }
            );
        };

        request.onsuccess = () => {
            resolve(request.result);
        };

        request.onerror = () => {
            reject(request.error);
        };

    });

}


// ===================================
// 2. DATABASE OPERATIONS
// ===================================

function databaseRequest(mode, operation) {

    return new Promise((resolve, reject) => {

        const transaction = database.transaction(
            STORE_NAME,
            mode
        );

        const request = operation(
            transaction.objectStore(STORE_NAME)
        );

        transaction.oncomplete = () => {
            resolve(request?.result);
        };

        transaction.onerror = () => {
            reject(transaction.error);
        };

    });

}


// ===================================
// 3. FILE SIZE
// ===================================

function formatSize(bytes) {

    if (bytes < 1024) {
        return bytes + " B";
    }

    if (bytes < 1024 * 1024) {
        return (bytes / 1024).toFixed(1) + " KB";
    }

    return (
        bytes / (1024 * 1024)
    ).toFixed(1) + " MB";

}


// ===================================
// 4. AUTOMATIC CATEGORY
// ===================================

function getCategory(filename) {

    const name = filename.toLowerCase();

    if (/kube|helm|ingress/.test(name))
        return "Kubernetes";

    if (/aws|ec2|s3|vpc|cloudwatch/.test(name))
        return "AWS";

    if (/docker|container|compose/.test(name))
        return "Docker";

    if (/linux|bash|shell/.test(name))
        return "Linux";

    if (/jenkins|pipeline|github.?action|cicd/.test(name))
        return "CI/CD";

    if (/grafana|prometheus|monitor/.test(name))
        return "Monitoring";

    return "Other";

}


// ===================================
// 5. UPLOAD FILES
// ===================================

async function uploadFiles(files) {

    for (const file of files) {

        let textContent = "";

        // Read supported text files for searching and preview
        const isTextFile =
            /\.(txt|md|yaml|yml|json|sh|py|js|html|css|xml|log|conf|ini)$/i
            .test(file.name);

        if (isTextFile && file.size <= 2 * 1024 * 1024) {

            try {
                textContent = await file.text();
            } catch (error) {
                console.log("Text preview unavailable", error);
            }

        }

        // Prepare file information
        const note = {

            id: crypto.randomUUID(),

            name: file.name,

            size: file.size,

            type: file.type || "application/octet-stream",

            date: Date.now(),

            category: getCategory(file.name),

            file: file,

            textContent: textContent

        };

        // Save original file in IndexedDB
        await databaseRequest(
            "readwrite",
            store => store.put(note)
        );

    }

    await loadNotes();

}


// ===================================
// 6. LOAD SAVED NOTES
// ===================================

async function loadNotes() {

    savedNotes = await databaseRequest(
        "readonly",
        store => store.getAll()
    );

    displayNotes();

}


// ===================================
// 7. DISPLAY NOTES
// ===================================

function displayNotes() {

    const search = getElement("searchInput")
        .value.toLowerCase();

    const sort = getElement("sortSelect").value;

    let notes = savedNotes.filter(note => {

        const categoryMatches =
            selectedCategory === "All" ||
            note.category === selectedCategory;

        const searchMatches =
            (note.name + " " + note.textContent)
            .toLowerCase()
            .includes(search);

        return categoryMatches && searchMatches;

    });


    // Sorting
    notes.sort((a, b) => {

        if (sort === "name") {
            return a.name.localeCompare(b.name);
        }

        if (sort === "oldest") {
            return a.date - b.date;
        }

        return b.date - a.date;

    });


    // Update statistics
    getElement("fileCount").textContent =
        savedNotes.length;

    const totalSize = savedNotes.reduce(
        (total, note) => total + note.size,
        0
    );

    getElement("storageUsed").textContent =
        formatSize(totalSize);

    getElement("resultCount").textContent =
        notes.length + " files";


    const container = getElement("notesList");

    container.replaceChildren();


    if (notes.length === 0) {

        const empty = document.createElement("p");

        empty.className = "empty";

        empty.textContent = "No matching notes found.";

        container.appendChild(empty);

        return;

    }


    // Create one card for every file
    notes.forEach(note => {

        const card = document.createElement("div");

        card.className = "note-card";


        const title = document.createElement("h3");

        title.textContent = note.name;


        const details = document.createElement("p");

        details.className = "note-meta";

        details.textContent =
            formatSize(note.size) +
            " | " +
            new Date(note.date).toLocaleDateString();


        const tag = document.createElement("span");

        tag.className = "tag";

        tag.textContent = note.category;


        const actions = document.createElement("div");

        actions.className = "actions";


        // Open button
        const openButton = document.createElement("button");

        openButton.textContent = "Open";

        openButton.onclick = () => previewFile(note);


        // Download button
        const downloadButton = document.createElement("button");

        downloadButton.textContent = "Download";

        downloadButton.onclick = () => downloadFile(note);


        // Delete button
        const deleteButton = document.createElement("button");

        deleteButton.textContent = "Delete";

        deleteButton.className = "delete";

        deleteButton.onclick = () => deleteFile(note);


        actions.append(
            openButton,
            downloadButton,
            deleteButton
        );

        card.append(
            title,
            details,
            tag,
            actions
        );

        container.appendChild(card);

    });

}


// ===================================
// 8. DOWNLOAD FILE
// ===================================

function downloadFile(note) {

    const url = URL.createObjectURL(note.file);

    const link = document.createElement("a");

    link.href = url;

    link.download = note.name;

    link.click();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);

}


// ===================================
// 9. PREVIEW FILE
// ===================================

function previewFile(note) {

    const dialog = getElement("previewDialog");

    const content = getElement("previewContent");

    getElement("previewTitle").textContent =
        note.name;

    content.replaceChildren();


    // Preview text files
    if (note.textContent) {

        const pre = document.createElement("pre");

        pre.className = "text-preview";

        pre.textContent = note.textContent;

        content.appendChild(pre);

    }

    // Preview PDF files
    else if (
        note.type === "application/pdf" ||
        note.name.toLowerCase().endsWith(".pdf")
    ) {

        const iframe = document.createElement("iframe");

        iframe.className = "pdf-preview";

        iframe.src = URL.createObjectURL(note.file);

        content.appendChild(iframe);

    }

    // Other file types
    else {

        const message = document.createElement("p");

        message.textContent =
            "Preview is unavailable for this file type. Use Download to open it.";

        content.appendChild(message);

    }

    dialog.showModal();

}


// ===================================
// 10. DELETE FILE
// ===================================

async function deleteFile(note) {

    const confirmDelete = confirm(
        "Are you sure you want to delete " + note.name + "?"
    );

    if (!confirmDelete) {
        return;
    }

    await databaseRequest(
        "readwrite",
        store => store.delete(note.id)
    );

    await loadNotes();

}


// ===================================
// 11. EXPORT BACKUP
// ===================================

async function exportBackup() {

    const backupFiles = [];

    for (const note of savedNotes) {

        const bytes = new Uint8Array(
            await note.file.arrayBuffer()
        );

        backupFiles.push({

            name: note.name,

            size: note.size,

            type: note.type,

            date: note.date,

            category: note.category,

            data: Array.from(bytes)

        });

    }

    const backup = new Blob(
        [JSON.stringify(backupFiles)],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(backup);

    const link = document.createElement("a");

    link.href = url;

    link.download = "DevOps-Notes-Backup.json";

    link.click();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);

}


// ===================================
// 12. CATEGORY FILTER
// ===================================

document.querySelectorAll(".category").forEach(button => {

    button.addEventListener("click", () => {

        selectedCategory = button.dataset.category;

        document.querySelectorAll(".category").forEach(item => {

            item.classList.toggle(
                "active",
                item === button
            );

        });

        displayNotes();

    });

});


// ===================================
// 13. SEARCH
// ===================================

getElement("searchInput").addEventListener(
    "input",
    displayNotes
);


// ===================================
// 14. SORT
// ===================================

getElement("sortSelect").addEventListener(
    "change",
    displayNotes
);


// ===================================
// 15. UPLOAD BUTTON
// ===================================

getElement("fileInput").addEventListener(
    "change",
    event => uploadFiles(event.target.files)
);


// ===================================
// 16. DRAG AND DROP
// ===================================

const dropArea = getElement("dropArea");

dropArea.addEventListener("dragover", event => {

    event.preventDefault();

    dropArea.style.background = "#eef0ff";

});

dropArea.addEventListener("dragleave", () => {

    dropArea.style.background = "#fafbff";

});

dropArea.addEventListener("drop", event => {

    event.preventDefault();

    dropArea.style.background = "#fafbff";

    uploadFiles(event.dataTransfer.files);

});


// ===================================
// 17. BACKUP BUTTON
// ===================================

getElement("backupButton").addEventListener(
    "click",
    exportBackup
);


// ===================================
// 18. CLOSE PREVIEW
// ===================================

getElement("closePreview").addEventListener(
    "click",
    () => getElement("previewDialog").close()
);


// ===================================
// 19. START WEBSITE
// ===================================

async function startWebsite() {

    try {

        database = await openDatabase();

        await loadNotes();

        console.log("DevOps Notes Vault started successfully.");

    }

    catch (error) {

        console.error(error);

        alert(
            "Unable to start the notes database: " +
            error.message
        );

    }

}

startWebsite();
