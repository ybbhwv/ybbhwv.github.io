const { createApp, ref, reactive, computed, onMounted, onBeforeUnmount } = Vue;

const FRIENDLY_ERROR_MESSAGE = "内容暂时无法加载，请稍后刷新重试。";

const longDateFormatter = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric"
});

const shortDateFormatter = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "numeric"
});

createApp({
    setup() {
        const contentRepo = {
            owner: "ybbhwv",
            repo: "ybbhwv.github.io",
            branch: "main"
        };
        const site = reactive({
            brand: "爱情时光机",
            loginLabel: "登录 CMS",
            adminPath: "admin/",
            heroTitlePrefix: "我们的",
            heroTitleHighlight: "爱情故事",
            heroDescription: "记录每一个心动瞬间，珍藏每一份美好回忆。",
            profileLeftImage: "content/images/profile-left.svg",
            profileLeftAlt: "左侧人物头像",
            profileRightImage: "content/images/profile-right.svg",
            profileRightAlt: "右侧人物头像",
            footerCopy: "© 2026 爱情时光机",
            footerTagline: "Made with love for you"
        });
        const startDate = ref("");
        const anniversaries = ref([]);
        const memories = ref([]);
        const timelineEvents = ref([]);
        const contentState = reactive({
            loading: true,
            error: "",
            errorDetail: ""
        });
        const togetherTime = reactive({
            years: 0,
            months: 0,
            days: 0,
            hours: 0,
            minutes: 0,
            seconds: 0
        });
        const togetherTotalDays = ref(0);
        const showTogetherTimeAsTotalDays = ref(false);
        const anniversaryCountdown = reactive({
            days: 0,
            hours: 0,
            minutes: 0,
            seconds: 0
        });
        const mobileMenuOpen = ref(false);
        const nowTick = ref(Date.now());

        let timerId = null;

        const toggleMobileMenu = () => {
            mobileMenuOpen.value = !mobileMenuOpen.value;
        };

        const toggleTogetherTimeDisplay = () => {
            showTogetherTimeAsTotalDays.value = !showTogetherTimeAsTotalDays.value;
        };

        const onTogetherTimeKeydown = (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                toggleTogetherTimeDisplay();
            }
        };

        const fetchText = async (path) => {
            const response = await fetch(path, { cache: "no-cache" });
            if (!response.ok) {
                throw new Error(`读取 ${path} 失败，HTTP ${response.status}`);
            }

            return response.text();
        };

        const loadText = fetchText;

        const loadJson = async (path) => {
            const text = await fetchText(path);

            try {
                return JSON.parse(text);
            } catch (error) {
                throw new Error(`解析 ${path} 失败：${error instanceof Error ? error.message : "非法 JSON"}`);
            }
        };

        const parseDate = (value) => {
            if (!value) {
                return null;
            }

            const normalizedValue = value.includes("T") ? value : `${value}T00:00:00`;
            const parsed = new Date(normalizedValue);
            return Number.isNaN(parsed.getTime()) ? null : parsed;
        };

        const formatDate = (value, style = "long") => {
            const parsed = value instanceof Date ? value : parseDate(value);
            if (!parsed) {
                return "未设置";
            }

            return (style === "short" ? shortDateFormatter : longDateFormatter).format(parsed);
        };

        const parseFrontmatter = (documentText) => {
            const match = documentText.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
            if (!match) {
                return null;
            }

            const [, frontmatterBlock, bodyBlock] = match;
            const data = {};

            frontmatterBlock.split(/\r?\n/).forEach((line) => {
                const separatorIndex = line.indexOf(":");
                if (separatorIndex === -1) {
                    return;
                }

                const key = line.slice(0, separatorIndex).trim();
                let value = line.slice(separatorIndex + 1).trim();
                if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
                    value = value.slice(1, -1);
                }
                data[key] = value;
            });

            return {
                ...data,
                description: bodyBlock.trim()
            };
        };

        const isLocalPreview = () => {
            return ["localhost", "127.0.0.1"].includes(window.location.hostname) || window.location.protocol === "file:";
        };

        const listCollectionEntriesFromDirectory = async (directory) => {
            try {
                const response = await fetch(`${directory}/`, { cache: "no-cache" });
                if (!response.ok) {
                    return [];
                }

                const html = await response.text();
                const documentNode = new DOMParser().parseFromString(html, "text/html");
                return [...new Set(
                    Array.from(documentNode.querySelectorAll("a[href]"))
                        .map((link) => link.getAttribute("href") || "")
                        .map((href) => href.split("/").filter(Boolean).pop() || "")
                        .filter((name) => name.endsWith(".md"))
                )].sort();
            } catch (error) {
                return [];
            }
        };

        const listCollectionEntriesFromGitHub = async (directory) => {
            try {
                const response = await fetch(
                    `https://api.github.com/repos/${contentRepo.owner}/${contentRepo.repo}/contents/${directory}?ref=${contentRepo.branch}`,
                    {
                        cache: "no-cache",
                        headers: {
                            Accept: "application/vnd.github+json"
                        }
                    }
                );

                if (!response.ok) {
                    let reason = `GitHub API HTTP ${response.status}`;
                    try {
                        const payload = await response.json();
                        if (payload && typeof payload.message === "string" && payload.message) {
                            reason = `${reason}: ${payload.message}`;
                        }
                    } catch (error) {
                        // Ignore response parsing failures and keep the status-based reason.
                    }

                    return {
                        entries: [],
                        reason
                    };
                }

                const payload = await response.json();
                if (!Array.isArray(payload)) {
                    return {
                        entries: [],
                        reason: "GitHub API returned non-directory data."
                    };
                }

                return {
                    entries: payload
                        .filter((item) => item && item.type === "file" && typeof item.name === "string" && item.name.endsWith(".md"))
                        .map((item) => item.name)
                        .sort(),
                    reason: ""
                };
            } catch (error) {
                return {
                    entries: [],
                    reason: error instanceof Error ? error.message : "GitHub API request failed."
                };
            }
        };

        const loadManifest = async () => {
            try {
                const response = await fetch("content/collections.json", { cache: "no-cache" });
                if (!response.ok) {
                    return null;
                }

                const payload = await response.json();
                return payload && typeof payload === "object" ? payload : null;
            } catch (error) {
                return null;
            }
        };

        const listCollectionEntries = async (directory) => {
            if (isLocalPreview()) {
                const localEntries = await listCollectionEntriesFromDirectory(directory);
                if (localEntries.length > 0) {
                    return localEntries;
                }
            }

            const manifest = await loadManifest();
            const manifestEntries = manifest && Array.isArray(manifest[directory]) ? manifest[directory] : [];
            if (manifestEntries.length > 0) {
                return manifestEntries;
            }

            const remoteResult = await listCollectionEntriesFromGitHub(directory);
            if (remoteResult.entries.length > 0) {
                return remoteResult.entries;
            }

            const localEntries = await listCollectionEntriesFromDirectory(directory);
            if (localEntries.length > 0) {
                return localEntries;
            }

            const reasonSuffix = remoteResult.reason ? ` GitHub API error: ${remoteResult.reason}` : "";
            throw new Error(`Unable to read ${directory}. Confirm repository ${contentRepo.owner}/${contentRepo.repo} branch ${contentRepo.branch} is publicly accessible.${reasonSuffix}`);
        };

        const loadMarkdownCollection = async (directory) => {
            const fileNames = await listCollectionEntries(directory);
            const entries = await Promise.all(
                fileNames.map(async (fileName) => {
                    const documentText = await loadText(`${directory}/${fileName}`);
                    const parsedEntry = parseFrontmatter(documentText);
                    if (!parsedEntry) {
                        throw new Error(`解析 ${directory}/${fileName} 失败，缺少合法的 frontmatter。`);
                    }
                    return parsedEntry;
                })
            );

            return entries;
        };

        const buildNextOccurrence = (dateValue, now) => {
            const parsed = parseDate(dateValue);
            if (!parsed) {
                return null;
            }

            const nextOccurrence = new Date(now.getFullYear(), parsed.getMonth(), parsed.getDate(), 0, 0, 0, 0);

            if (nextOccurrence < now) {
                nextOccurrence.setFullYear(nextOccurrence.getFullYear() + 1);
            }

            return nextOccurrence;
        };

        const sortedAnniversaries = computed(() => {
            const now = new Date(nowTick.value);

            return [...anniversaries.value]
                .map((item) => ({
                    ...item,
                    nextOccurrence: buildNextOccurrence(item.date, now)
                }))
                .filter((item) => item.nextOccurrence)
                .sort((left, right) => left.nextOccurrence - right.nextOccurrence);
        });

        const nextAnniversary = computed(() => {
            return sortedAnniversaries.value[0] || null;
        });

        const calculateTogetherTime = () => {
            const start = parseDate(startDate.value);
            if (!start) {
                return;
            }

            const now = new Date(nowTick.value);
            let years = now.getFullYear() - start.getFullYear();
            let months = now.getMonth() - start.getMonth();
            let days = now.getDate() - start.getDate();

            if (days < 0) {
                months -= 1;
                const lastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
                days += lastMonth.getDate();
            }

            if (months < 0) {
                years -= 1;
                months += 12;
            }

            // 按年月日锚定后再取余数，得到真实的 时/分/秒（而非当前钟表时间）。
            const anchor = new Date(start.getTime());
            anchor.setFullYear(start.getFullYear() + years);
            anchor.setMonth(start.getMonth() + months);
            anchor.setDate(start.getDate() + days);

            const remainderMs = Math.max(0, now.getTime() - anchor.getTime());

            togetherTime.years = years;
            togetherTime.months = months;
            togetherTime.days = days;
            togetherTime.hours = Math.floor(remainderMs / (1000 * 60 * 60));
            togetherTime.minutes = Math.floor(remainderMs / (1000 * 60)) % 60;
            togetherTime.seconds = Math.floor(remainderMs / 1000) % 60;
            togetherTotalDays.value = Math.max(0, Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
        };

        const calculateAnniversaryCountdown = () => {
            if (!nextAnniversary.value) {
                anniversaryCountdown.days = 0;
                anniversaryCountdown.hours = 0;
                anniversaryCountdown.minutes = 0;
                anniversaryCountdown.seconds = 0;
                return;
            }

            const now = new Date(nowTick.value);
            const diff = nextAnniversary.value.nextOccurrence.getTime() - now.getTime();
            const safeDiff = Math.max(diff, 0);

            anniversaryCountdown.days = Math.floor(safeDiff / (1000 * 60 * 60 * 24));
            anniversaryCountdown.hours = Math.floor((safeDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            anniversaryCountdown.minutes = Math.floor((safeDiff % (1000 * 60 * 60)) / (1000 * 60));
            anniversaryCountdown.seconds = Math.floor((safeDiff % (1000 * 60)) / 1000);
        };

        const tick = () => {
            nowTick.value = Date.now();
            calculateTogetherTime();
            calculateAnniversaryCountdown();
        };

        const startTimer = () => {
            if (!timerId) {
                timerId = window.setInterval(tick, 1000);
            }
        };

        const stopTimer = () => {
            if (timerId) {
                window.clearInterval(timerId);
                timerId = null;
            }
        };

        const handleVisibilityChange = () => {
            if (document.hidden) {
                stopTimer();
            } else {
                tick();
                startTimer();
            }
        };

        const loadContent = async () => {
            contentState.loading = true;
            contentState.error = "";
            contentState.errorDetail = "";

            try {
                const [siteData, startData, anniversaryData, memoriesData, timelineData] = await Promise.all([
                    loadJson("content/site.json"),
                    loadJson("content/start.json"),
                    loadJson("content/anniversary.json"),
                    loadMarkdownCollection("content/memories"),
                    loadMarkdownCollection("content/timeline_events")
                ]);

                Object.assign(site, siteData);
                startDate.value = startData.date;
                anniversaries.value = (Array.isArray(anniversaryData) ? anniversaryData : []).sort((left, right) => parseDate(left.date) - parseDate(right.date));
                memories.value = (Array.isArray(memoriesData) ? memoriesData : []).sort((left, right) => parseDate(left.date) - parseDate(right.date));
                timelineEvents.value = (Array.isArray(timelineData) ? timelineData : []).sort((left, right) => parseDate(left.date) - parseDate(right.date));
                tick();
            } catch (error) {
                const detail = error instanceof Error ? error.message : String(error);
                console.error("内容加载失败：", error);
                contentState.error = FRIENDLY_ERROR_MESSAGE;
                contentState.errorDetail = detail;
            } finally {
                contentState.loading = false;
            }
        };

        onMounted(async () => {
            document.addEventListener("visibilitychange", handleVisibilityChange);
            await loadContent();
            startTimer();
        });

        onBeforeUnmount(() => {
            stopTimer();
            document.removeEventListener("visibilitychange", handleVisibilityChange);
        });

        return {
            site,
            startDate,
            memories,
            timelineEvents,
            togetherTime,
            togetherTotalDays,
            showTogetherTimeAsTotalDays,
            anniversaryCountdown,
            contentState,
            sortedAnniversaries,
            nextAnniversary,
            mobileMenuOpen,
            formatDate,
            toggleMobileMenu,
            toggleTogetherTimeDisplay,
            onTogetherTimeKeydown
        };
    }
}).mount("#app");