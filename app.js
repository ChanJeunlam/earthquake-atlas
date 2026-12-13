(() => {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const yearSelect = document.querySelector("#year-select");
  const minimumYear = 1900;
  for (let year = currentYear; year >= minimumYear; year -= 1) {
    const option = document.createElement("option");
    option.value = String(year);
    option.textContent = year === currentYear ? `${year} · 今年` : String(year);
    yearSelect.append(option);
  }
  document.querySelector("#year-range-end").textContent = currentYear;

  const apiBase = (
    window.EARTHQUAKE_API_URL || "https://YOUR-VERCEL-PROJECT.vercel.app"
  ).replace(/\/$/, "");
  const viewer = new Cesium.Viewer("cesiumContainer", {
    animation: false,
    timeline: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
    baseLayer: new Cesium.ImageryLayer(
      new Cesium.OpenStreetMapImageryProvider({
        url: "https://tile.openstreetmap.org/",
      }),
    ),
    shouldAnimate: true,
    requestRenderMode: true, maximumRenderTimeChange: Infinity,
    terrainProvider: new Cesium.EllipsoidTerrainProvider(),
  });
  viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString("#0a1723");
  viewer.scene.globe.enableLighting = true;
  viewer.scene.globe.showGroundAtmosphere = true;
  viewer.scene.skyAtmosphere.show = true;
  viewer.scene.backgroundColor = Cesium.Color.fromCssColorString("#07111c");
  viewer.scene.globe.depthTestAgainstTerrain = false;
  viewer.camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(12, 18, 25500000),
    orientation: { heading: 0, pitch: -Cesium.Math.PI_OVER_TWO, roll: 0 },
  });

  const countryLabels = [];
  async function addCountryLayer() {
    try {
      const countries = await Cesium.GeoJsonDataSource.load(
        "./data/countries.geojson",
        {
          stroke: Cesium.Color.fromCssColorString("#d4e5ee").withAlpha(0.72),
          strokeWidth: 1.35,
          fill: Cesium.Color.fromCssColorString("#5f8798").withAlpha(0.025),
          clampToGround: true,
        },
      );
      await viewer.dataSources.add(countries);
      const time = Cesium.JulianDate.now();
      for (const country of countries.entities.values) {
        const value = (key) => country.properties?.[key]?.getValue(time);
        const longitude = Number(value("label_x"));
        const latitude = Number(value("label_y"));
        if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) continue;
        const rank = Number(value("label_rank")) || 7;
        const name = value("name_zh") || value("name_en");
        const label = viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(longitude, latitude, 12000),
          label: {
            text: name,
            font: '600 14px "Noto Sans SC", sans-serif',
            fillColor: Cesium.Color.fromCssColorString("#f5f8fb"),
            outlineColor: Cesium.Color.fromCssColorString("#07111c"),
            outlineWidth: 3,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(
              0,
              60000000,
            ),
            scaleByDistance: new Cesium.NearFarScalar(
              12000000,
              1.05,
              36000000,
              0.62,
            ),
          },
        });
        countryLabels.push({ label, rank });
      }
      updateCountryLabels();
    } catch (error) {
      console.error(
        "Country boundaries or labels could not be loaded:",
        error.message,
      );
    }
  }
  function updateCountryLabels() {
    const height = viewer.camera.positionCartographic.height;
    const maxRank = height > 18000000 ? 2 : height > 10000000 ? 4 : 7;
    countryLabels.forEach(({ label, rank }) => {
      label.show = rank <= maxRank;
    });
  }
  viewer.camera.moveEnd.addEventListener(updateCountryLabels);
  addCountryLayer();

  let selectedMagnitude = 2.5;
  let selectedMonth = 0;
  let allEvents = [];
  const dots = viewer.scene.primitives.add(
    new Cesium.PointPrimitiveCollection(),
  );
  let spinning = true;
  let requestId = 0;
  const statusChip = document.querySelector("#status-chip");
  const statusText = document.querySelector("#status-text");
  const eventCard = document.querySelector("#event-card");
  const formatCount = new Intl.NumberFormat("en-US");
  const layout = matchMedia("(max-width: 1100px), (max-height: 760px)");
  let compactMode = layout.matches;
  const filters = document.querySelector("#filters");
  const done = document.querySelector("#done");
  const spin = document.querySelector("#toggle-spin");
  function setSpin(value) {
    spinning = value;
    spin.classList.toggle("active", value);
    spin.setAttribute("aria-pressed", String(value));
    viewer.scene.requestRender();
  }
  function panel(open) {
    document.body.classList.toggle("filtering", open);
    filters.setAttribute("aria-expanded", String(open));
    if (open) {
      eventCard.classList.add("hidden");
      done.focus();
    } else if (compactMode) filters.focus();
  }
  filters.onclick = () => panel(!document.body.classList.contains("filtering"));
  done.onclick = document.querySelector("#shade").onclick = () => panel(false);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      panel(false);
      eventCard.classList.add("hidden");
    }
  });
  setSpin(
    !compactMode && !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  viewer.targetFrameRate = compactMode ? 30 : 60;
  viewer.canvas.addEventListener("pointerdown", () => setSpin(false), {
    passive: true,
  });
  new ResizeObserver(() =>
    requestAnimationFrame(() => viewer.resize()),
  ).observe(document.querySelector("#cesiumContainer"));
  layout.addEventListener("change", () => {
    compactMode = layout.matches;
    panel(false);
    viewer.targetFrameRate = compactMode ? 30 : 60;
    loadYear(Number(yearSelect.value));
  });

  async function emergencyCatalog(year) {
    if (year !== 2026) throw new Error("该年份暂无静态备份");
    const response = await fetch("./data/2026-m6.json");
    if (!response.ok) throw new Error("静态备份无法读取");
    const rows = await response.json();
    const features = rows.map(([id, time, mag, place, ...coordinates]) => ({
      type: "Feature",
      id,
      properties: { time, mag, place, type: "earthquake" },
      geometry: { type: "Point", coordinates },
    }));
    return { source: "snapshot", features };
  }

  async function fetchUSGSDirect(year, minMagnitude) {
    const requestedMonths =
      compactMode && selectedMonth
        ? [selectedMonth]
        : Array.from({ length: 12 }, (_, index) => index + 1);
    const months = await Promise.all(
      requestedMonths.map(async (month) => {
        const starttime = `${year}-${String(month).padStart(2, "0")}-01`;
        const endtime = new Date(Date.UTC(year, month, 1))
          .toISOString()
          .slice(0, 10);
        const query = new URLSearchParams({
          format: "geojson",
          starttime,
          endtime,
          minmagnitude: "2.5",
          orderby: "time-asc",
          limit: "20000",
        });
        const response = await fetch(
          `https://earthquake.usgs.gov/fdsnws/event/1/query?${query}`,
          { signal: AbortSignal.timeout(18000) },
        );
        if (!response.ok) throw new Error(`USGS ${response.status}`);
        const catalog = await response.json();
        const features = catalog.features || [];
        return {
          features,
          capped: (catalog.metadata?.count ?? features.length) >= 20000,
        };
      }),
    );
    let features = months
      .flatMap((month) => month.features)
      .sort((a, b) => a.properties.time - b.properties.time)
      .filter((event) => Number(event.properties.mag) >= minMagnitude);
    const count = features.length;
    if (compactMode && !selectedMonth && features.length > 5000)
      features = features.filter(
        (_, index) => index % Math.ceil(features.length / 5000) === 0,
      );
    return {
      type: "FeatureCollection",
      source: "usgs-direct",
      features,
      metadata: {
        year,
        month: selectedMonth,
        minmagnitude: minMagnitude,
        count,
        renderedCount: features.length,
        capped: months.some((month) => month.capped),
      },
    };
  }

  const colorForDepth = (depth) => {
    const km = Math.max(0, Number(depth) || 0);
    if (km < 70)
      return Cesium.Color.fromCssColorString("#ff765e").withAlpha(0.94);
    if (km < 300)
      return Cesium.Color.fromCssColorString("#55d2a2").withAlpha(0.94);
    return Cesium.Color.fromCssColorString("#62a8ff").withAlpha(0.94);
  };
  function drawEvents() {
    eventCard.classList.add("hidden");
    dots.removeAll(); viewer.scene.requestRender();
    const events = allEvents.filter((event) => {
      if (Number(event.properties.mag) < selectedMagnitude) return false;
      if (!selectedMonth) return true;
      return (
        new Date(event.properties.time).getUTCMonth() + 1 === selectedMonth
      );
    });
    const stride = Math.max(
      1,
      Math.ceil(events.length / (compactMode ? 6000 : 24000)),
    );
    const renderEvents = events.filter((_, index) => index % stride === 0);
    for (const event of renderEvents) {
      const [longitude, latitude, rawDepth] = event.geometry.coordinates;
      if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) continue;
      const magnitude = Number(event.properties.mag) || 0;
      const depth = Math.max(0, Number(rawDepth) || 0);
      const radius = Math.max(
        2.5,
        Math.min(12, 2.5 + (magnitude - 2.5) * 1.35),
      );
      dots.add({
        position: Cesium.Cartesian3.fromDegrees(
          longitude,
          latitude,
          Math.max(0, 700 - depth) * 120,
        ),
        pixelSize: radius * 2,
        color: colorForDepth(depth),
        outlineColor: Cesium.Color.fromCssColorString("#ffe2d5").withAlpha(0.8),
        outlineWidth: magnitude >= 6 ? 1 : 0,
        disableDepthTestDistance: 0,
        scaleByDistance: new Cesium.NearFarScalar(
          5e6,
          1.35,
          2e7,
          compactMode ? 0.85 : 0.55,
        ),
        id: { quake: event },
      });
    }
    document.querySelector("#event-count").textContent = formatCount.format(
      events.length,
    );
  }
  function setStatus(state, message) {
    statusChip.classList.remove("loaded", "error");
    if (state) statusChip.classList.add(state);
    statusText.textContent = message;
  }
  function updateYearLabels(year) {
    document.querySelector("#eyebrow-year").textContent = year;
    document.querySelector("#timeline-year").textContent = year;
    updateTimelineRange(year);
  }
  function updateTimelineRange(year) {
    const monthNames = [
      "JAN",
      "FEB",
      "MAR",
      "APR",
      "MAY",
      "JUN",
      "JUL",
      "AUG",
      "SEP",
      "OCT",
      "NOV",
      "DEC",
    ];
    const dateRange = document.querySelector("#date-range");
    const monthLabel = document.querySelector("#month-label");
    if (!selectedMonth) {
      dateRange.textContent = `JAN 01 — DEC 31, ${year}`;
      monthLabel.textContent = compactMode ? year + " 全年" : "全年";
    } else {
      const lastDay = new Date(Date.UTC(year, selectedMonth, 0)).getUTCDate();
      dateRange.textContent = `${monthNames[selectedMonth - 1]} 01 — ${monthNames[selectedMonth - 1]} ${String(lastDay).padStart(2, "0")}, ${year}`;
      monthLabel.textContent = `${year}年${selectedMonth}月`;
    }
    document.querySelector("#track-progress").style.width =
      `${(selectedMonth / 12) * 100}%`;
    document.querySelector("#month-range").value = String(selectedMonth);
  }
  function showEvent(event) {
    const [longitude, latitude, depth] = event.geometry.coordinates;
    const props = event.properties;
    document.querySelector("#event-mag").textContent =
      `M ${Number(props.mag).toFixed(1)}`;
    document.querySelector("#event-place").textContent =
      props.place || "位置未注明";
    document.querySelector("#event-time").textContent = new Date(
      props.time,
    ).toLocaleString("zh-CN", {
      timeZone: "UTC",
      hour12: false,
      timeZoneName: "short",
    });
    document.querySelector("#event-depth").textContent =
      `${Number(depth).toFixed(1)} km 深度 · ${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`;
    const link = document.querySelector("#event-link");
    link.href =
      props.url ||
      `https://earthquake.usgs.gov/earthquakes/eventpage/${event.id}`;
    eventCard.classList.remove("hidden");
  }
  async function loadYear(year, { force = false } = {}) {
    const id = ++requestId;
    if (compactMode) {
      dots.removeAll(); viewer.scene.requestRender();
      eventCard.classList.add("hidden");
    }
    updateYearLabels(year);
    setStatus("", "正在读取地震目录");
    document.querySelector("#event-count").textContent = "…";
    try {
      const url = new URL(`${apiBase}/api/earthquakes`, window.location.href);
      url.searchParams.set("year", year);
      url.searchParams.set(
        "minmagnitude",
        String(compactMode ? selectedMagnitude : 2.5),
      );
      if (compactMode) {
        url.searchParams.set("compact", "1");
        url.searchParams.set("month", String(selectedMonth));
      }
      if (force) url.searchParams.set("refresh", "1");
      let payload;
      try {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 25000);
        let response;
        try {
          response = await fetch(url, {
            headers: { Accept: "application/json" },
            signal: controller.signal,
          });
        } finally {
          window.clearTimeout(timeout);
        }
        if (!response.ok) throw new Error(`Vercel API ${response.status}`);
        payload = await response.json();
      } catch (apiError) {
        if (id !== requestId) return;
        setStatus("", "后端暂不可达，正在直连 USGS");
        try {
          payload = await fetchUSGSDirect(
            year,
            compactMode ? selectedMagnitude : 2.5,
          );
        } catch (directError) {
          if (id !== requestId) return;
          payload = await emergencyCatalog(year);
        }
      }
      if (id !== requestId) return;
      allEvents = payload.features || [];
      drawEvents();
      if (compactMode && payload.source !== "snapshot")
        document.querySelector("#event-count").textContent = formatCount.format(
          payload.metadata?.count ?? allEvents.length,
        );
      if (payload.source === "snapshot") {
        setStatus("loaded", "静态备份 · 2026 年 M6.0+ · 截至 12 月 12 日 UTC");
        document.querySelector("#render-note").textContent =
          "仅含 USGS 强震记录，在线目录暂不可用";
      }
      const catalogCount = Number(payload.metadata?.count ?? allEvents.length);
      const countLabel = payload.metadata?.capped
        ? `至少 ${formatCount.format(catalogCount)}`
        : formatCount.format(catalogCount);
      const sourceLabel =
        payload.source === "supabase"
          ? "数据库缓存"
          : payload.source === "usgs-direct"
            ? "USGS 直连"
            : "USGS";
      if (payload.source !== "snapshot")
        setStatus(
          "loaded",
          `${year}${selectedMonth ? `年${selectedMonth}月` : " 年"}目录 · ${countLabel} 条 · ${sourceLabel}`,
        );
      if (payload.source !== "snapshot")
        document.querySelector("#render-note").textContent =
          compactMode && catalogCount > allEvents.length
            ? `地图显示 ${formatCount.format(allEvents.length)} 个点；目录共 ${formatCount.format(catalogCount)} 场`
            : "拖动圆点可查看单月";
      const depths = allEvents.map(
        (event) => Number(event.geometry.coordinates[2]) || 0,
      );
      if (depths.length)
        document.querySelector("#depth-range").textContent =
          `${Math.min(...depths).toFixed(0)} – ${Math.max(...depths).toFixed(0)} KM`;
    } catch (error) {
      if (id !== requestId) return;
      allEvents = [];
      drawEvents();
      setStatus(
        "error",
        apiBase.includes("YOUR-VERCEL-PROJECT")
          ? "请配置 Vercel API 地址"
          : `目录连接失败；请在微信右上角“…”选择“在浏览器打开”重试。(${error.message})`,
      );
    }
  }

  viewer.screenSpaceEventHandler.setInputAction((movement) => {
    const picked = viewer.scene.pick(
      movement.position,
      compactMode ? 15 : 5,
      compactMode ? 15 : 5,
    );
    if (Cesium.defined(picked) && picked.id?.quake) showEvent(picked.id.quake);
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  viewer.clock.onTick.addEventListener((clock) => {
    if (!spinning || viewer.scene.mode !== Cesium.SceneMode.SCENE3D) return;
    const camera = viewer.camera;
    camera.rotate(Cesium.Cartesian3.UNIT_Z, -0.000035 * clock.multiplier);
  });
  yearSelect.addEventListener("change", () => {
    selectedMonth = 0;
    updateYearLabels(Number(yearSelect.value));
    loadYear(Number(yearSelect.value));
  });
  document.querySelector("#month-range").addEventListener("input", (event) => {
    selectedMonth = Number(event.currentTarget.value);
    updateTimelineRange(Number(yearSelect.value));
    if (!compactMode) drawEvents();
  });
  document.querySelector("#month-range").addEventListener("change", () => {
    if (compactMode) loadYear(Number(yearSelect.value));
  });
  document.querySelectorAll(".mag-option").forEach((button) =>
    button.addEventListener("click", () => {
      selectedMagnitude = Number(button.dataset.mag);
      filters.textContent = "筛选 · M" + selectedMagnitude.toFixed(1) + "+";
      document
        .querySelectorAll(".mag-option")
        .forEach((item) => item.classList.toggle("active", item === button));
      document.querySelector("#magnitude-label").textContent =
        `M ${selectedMagnitude.toFixed(1)}+`;
      if (compactMode) loadYear(Number(yearSelect.value));
      else drawEvents();
    }),
  );
  document
    .querySelector("#reload-year")
    .addEventListener("click", () =>
      loadYear(Number(yearSelect.value), { force: true }),
    );
  document
    .querySelector("#reset-view")
    .addEventListener("click", () =>
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(12, 18, 25500000),
        duration: 1.2,
      }),
    );
  document
    .querySelector("#zoom-in")
    .addEventListener("click", () =>
      viewer.camera.zoomIn(viewer.camera.positionCartographic.height * 0.25),
    );
  document
    .querySelector("#zoom-out")
    .addEventListener("click", () =>
      viewer.camera.zoomOut(viewer.camera.positionCartographic.height * 0.25),
    );
  document.querySelector("#toggle-spin").addEventListener("click", (event) => {
    setSpin(!spinning);
  });
  document
    .querySelector("#event-close")
    .addEventListener("click", () => eventCard.classList.add("hidden"));
  const updateClock = () => {
    document.querySelector("#utc-clock").textContent =
      `UTC ${new Date().toISOString().slice(11, 19)}`;
  };
  updateClock();
  window.setInterval(updateClock, 1000);
  yearSelect.value = String(currentYear);
  loadYear(currentYear);
})();
