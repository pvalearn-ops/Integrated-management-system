// 設備人員檢查種類統計總表 (原獨立 GAS「重俊榕構組統計」移植)。
// 後端 getEquipStats 回傳個人數值表第一個分頁的顯示值，統計全部在這裡計算。

// 組別名單：新增或調整人員只要改這兩行 (目前為 116 年分組，順序同分組表：先中北、後中南)
const group1Names = ["賴俊發", "洪育德", "王詠民", "林佳珉", "鄭威煌", "胡天旻", "謝發政", "莊忠儒", "李旺璋", "李纘源", "曹文祥", "陳聖凱", "侯文彥", "石景元"];
const group2Names = ["卓育德", "廖昌東", "洪志明", "曾俊雄", "張立民", "李益州", "張峻鳴", "周宏憲", "劉維欽", "林學良"];

let globalStats = {};
let myChart = null;
let currentFilterType = 'all';

// 去空白、轉大寫，並統一異體字 (彦→彥)，避免試算表打字不同就對不上
function normalize(s) {
    return String(s).toUpperCase().replace(/\s+/g, "").replace(/彦/g, "彥");
}

function initStats() {
    globalStats = {};
    [...group1Names, ...group2Names].forEach(name => {
        let groupName = group1Names.includes(name) ? "重新竣工組" : "熔接構造組";
        globalStats[name] = { "C": 0, "R": 0, "M": 0, "W": 0, "U": 0, "Group": groupName };
    });
}

window.onload = async () => {
    const user = getCurrentUser();
    if (!user.userName) { window.location.href = "index.html"; return; }

    const perms = user.permissions || {};
    if (Object.keys(perms).length > 0 && !perms.equipStats) {
        document.getElementById('table-body').innerHTML = '<tr><td colspan="8" style="color:red;">權限不足，即將返回選單。</td></tr>';
        setTimeout(() => { window.location.href = 'menu.html'; }, 1800);
        return;
    }

    initStats();
    const res = await callApi('getEquipStats');
    if (!res.success) {
        document.getElementById('table-body').innerHTML = `<tr><td colspan="8" style="color:red;">資料讀取失敗：${res.message}</td></tr>`;
        return;
    }
    processData(res.rows);
};

function processData(rows) {
    if (!rows || rows.length < 2) return;

    let headerRow = rows[0];
    let headerRowIndex = 0;

    for (let i = 0; i < Math.min(10, rows.length); i++) {
        let str = normalize(rows[i].join(""));
        if (str.includes("姓名") && (str.includes("竣工") || str.includes("C") || str.includes("W") || str.includes("檢查"))) {
            headerRow = rows[i];
            headerRowIndex = i;
            break;
        }
    }

    let idxC = -1, idxR = -1, idxM = -1, idxW = -1, idxU = -1;
    headerRow.forEach((h, index) => {
        let s = normalize(h);
        if (s.includes("(C)竣工") || s === "竣工檢查") idxC = index;
        if (s.includes("(R)重新") || s === "重新檢查") idxR = index;
        if (s.includes("(M)變更") || s === "變更檢查") idxM = index;
        if (s.includes("(W)熔接") || s === "熔接檢查") idxW = index;
        if (s.includes("(U)構造") || s === "構造檢查") idxU = index;
    });

    const allNames = [...group1Names, ...group2Names];
    for (let i = headerRowIndex + 1; i < rows.length; i++) {
        let row = rows[i];
        let cellName = normalize(row[0]);
        let foundName = null;

        if (allNames.includes(cellName)) {
            foundName = cellName;
        } else {
            let rowStr = normalize(row.join(""));
            allNames.forEach(name => {
                if (rowStr.includes(name)) foundName = name;
            });
        }

        if (foundName) {
            const add = (idx, key) => {
                if (idx === -1) return;
                let val = parseFloat(row[idx]);
                if (!isNaN(val)) globalStats[foundName][key] += val;
            };
            add(idxC, 'C'); add(idxR, 'R'); add(idxM, 'M'); add(idxW, 'W'); add(idxU, 'U');
        }
    }
    applyFilter('all');
}

window.applyFilter = function(filterType) {
    currentFilterType = filterType;
    document.querySelectorAll('.filter-group button').forEach(btn => btn.classList.remove('active'));
    document.getElementById(`btn-${filterType}`).classList.add('active');

    let filteredNames = getFilteredNames();
    renderTable(filteredNames);
    renderChart(filteredNames);
};

window.updateChartOnly = function() {
    renderChart(getFilteredNames());
};

function getFilteredNames() {
    if (currentFilterType === 'group1') return group1Names;
    if (currentFilterType === 'group2') return group2Names;
    return [...group1Names, ...group2Names];
}

function renderChart(names) {
    const ctx = document.getElementById('myChart').getContext('2d');
    const series = [
        ['C', '(C)竣工', '#4a90e2'],
        ['R', '(R)重新', '#f5a623'],
        ['M', '(M)變更', '#d0021b'],
        ['W', '(W)熔接', '#50e3c2'],
        ['U', '(U)構造', '#b8e986']
    ];
    let datasets = series
        .filter(([key]) => document.getElementById('chk-' + key).checked)
        .map(([key, label, color]) => ({ label: label, data: names.map(n => globalStats[n][key]), backgroundColor: color }));

    if (myChart) myChart.destroy();
    myChart = new Chart(ctx, {
        type: 'bar',
        data: { labels: names, datasets: datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
            plugins: { legend: { position: 'bottom' } }
        }
    });
}

// 剛好等於 0 顯示橫線，負數以紅色強調，其他顯示數字
function formatValue(val) {
    if (val === 0) return '<span class="empty-cell">-</span>';
    if (val < 0) return `<span class="negative-num">${val}</span>`;
    return val;
}

function renderTable(names) {
    let html = '';
    names.forEach(name => {
        let data = globalStats[name];
        let total = data.C + data.R + data.M + data.W + data.U;
        html += `
            <tr>
                <td>${data.Group}</td>
                <td style="font-weight:bold;">${name}</td>
                <td>${formatValue(data.C)}</td>
                <td>${formatValue(data.R)}</td>
                <td>${formatValue(data.M)}</td>
                <td>${formatValue(data.W)}</td>
                <td>${formatValue(data.U)}</td>
                <td style="font-weight:bold; color:#005088;">${total}</td>
            </tr>
        `;
    });
    document.getElementById('table-body').innerHTML = html;
}
