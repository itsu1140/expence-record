// ─── Tag Hierarchy Settings ───────────────────────────────────────────────────
function hasCycle(hierarchy) {
    for (const startTag of Object.keys(hierarchy)) {
        const visited = new Set([startTag]);
        let cur = hierarchy[startTag];
        while (cur) {
            if (visited.has(cur)) return true;
            visited.add(cur);
            cur = hierarchy[cur];
        }
    }
    return false;
}

async function renderTagHierarchySettings() {
    const container = document.getElementById("hierarchy-settings");
    if (!container) return;
    container.innerHTML = "";

    const allTags = (await api.get("/api/all-tags")).sort();
    if (allTags.length === 0) {
        const empty = document.createElement("p");
        empty.className = "settings-empty";
        empty.textContent = "タグが設定された明細がありません";
        container.appendChild(empty);
        return;
    }

    const table = document.createElement("div");
    table.className = "hierarchy-table";

    allTags.forEach((tag) => {
        const row = document.createElement("div");
        row.className = "hierarchy-row";

        const nameInput = document.createElement("input");
        nameInput.className = "hierarchy-tag-input";
        nameInput.value = tag;
        nameInput.dataset.original = tag;

        async function applyRename() {
            const newName = nameInput.value.trim();
            const oldName = nameInput.dataset.original;
            if (!newName) { nameInput.value = oldName; return; }
            if (newName === oldName) return;
            try {
                await api.put("/api/tag/rename", { old_name: oldName, new_name: newName });
            } catch {
                nameInput.value = oldName;
                return;
            }
            nameInput.dataset.original = newName;
            // update all selector options and data-tag attributes in-place
            container.querySelectorAll(".hierarchy-parent-select").forEach((s) => {
                if (s.dataset.tag === oldName) s.dataset.tag = newName;
                Array.from(s.options).forEach((opt) => {
                    if (opt.value === oldName) { opt.value = newName; opt.textContent = newName; }
                });
                if (s.value === oldName) s.value = newName;
            });
            // update state
            state.allTags = state.allTags.map((t) => t === oldName ? newName : t);
            const h = state.tagHierarchy;
            if (h[oldName]) { h[newName] = h[oldName]; delete h[oldName]; }
            Object.keys(h).forEach((k) => { if (h[k] === oldName) h[k] = newName; });
        }

        nameInput.addEventListener("blur", applyRename);
        nameInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); nameInput.blur(); }
            if (e.key === "Escape") { nameInput.value = nameInput.dataset.original; nameInput.blur(); }
        });

        row.appendChild(nameInput);

        const arrow = document.createElement("span");
        arrow.className = "hierarchy-arrow";
        arrow.textContent = "→ 親:";
        row.appendChild(arrow);

        const sel = document.createElement("select");
        sel.className = "hierarchy-parent-select";
        sel.dataset.tag = tag;

        const noneOpt = document.createElement("option");
        noneOpt.value = "";
        noneOpt.textContent = "（なし）";
        sel.appendChild(noneOpt);

        allTags.filter((t) => t !== tag).forEach((t) => {
            const opt = document.createElement("option");
            opt.value = t;
            opt.textContent = t;
            if (state.tagHierarchy[tag] === t) opt.selected = true;
            sel.appendChild(opt);
        });

        row.appendChild(sel);
        table.appendChild(row);
    });

    container.appendChild(table);

    const actions = document.createElement("div");
    actions.className = "settings-actions";

    const saveBtn = document.createElement("button");
    saveBtn.className = "btn btn-primary";
    saveBtn.textContent = "保存";
    saveBtn.addEventListener("click", async () => {
        const hierarchy = {};
        container.querySelectorAll(".hierarchy-parent-select").forEach((s) => {
            if (s.value) hierarchy[s.dataset.tag] = s.value;
        });
        if (hasCycle(hierarchy)) {
            alert("循環参照が検出されました。親子関係を確認してください。");
            return;
        }
        state.tagHierarchy = await api.put("/api/tag-hierarchy", hierarchy);
        // 親タグへの合算結果が変わるため集計を取り直す
        [state.tagSummary, state.yearTagSummary] = await Promise.all([
            api.get(`/api/${state.year}/month/${state.month}/tag-summary`),
            api.get(`/api/${state.year}/tag-summary`),
        ]);
        saveBtn.textContent = "保存済み ✓";
        setTimeout(() => { saveBtn.textContent = "保存"; }, 1500);
    });
    actions.appendChild(saveBtn);

    container.appendChild(actions);
}
