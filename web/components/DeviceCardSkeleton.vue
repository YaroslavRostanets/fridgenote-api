<!-- Скелетон DeviceCard: та сама геометрія (рамка, міні-магніт, 3 рядки, низ із «Відв'язати»). -->
<template>
  <div class="device-card skeleton-card" aria-hidden="true">
    <div class="main">
      <div class="skeleton thumb" />
      <div class="body">
        <div class="row">
          <div class="skeleton line" style="width: 55%; height: 16px" />
          <div class="skeleton pill" style="width: 44px" />
        </div>
        <div class="row start">
          <div class="skeleton pill" style="width: 64px" />
          <div class="skeleton line" style="width: 34%" />
        </div>
        <div class="skeleton line" style="width: 72%" />
      </div>
    </div>
    <div class="footer">
      <div class="skeleton line" style="width: 110px; height: 14px" />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.device-card { overflow: hidden; }

.main {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px;
}

.thumb { width: 64px; aspect-ratio: 4 / 3; border-radius: 8px; flex-shrink: 0; }

.body { flex: 1; display: flex; flex-direction: column; gap: 9px; min-width: 0; }

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  &.start { justify-content: flex-start; }
}

.footer {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  min-height: 44px;
  padding: 0 14px;
  border-top: 1px dashed var(--line);
}
</style>
