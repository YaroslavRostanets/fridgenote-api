<script setup lang="ts">
/** Підтвердження дії: шторка знизу на телефоні, вікно по центру на ширших екранах. */
const props = withDefaults(defineProps<{
  open: boolean
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  busy?: boolean
  error?: string | null
}>(), {
  message: '',
  confirmLabel: 'Підтвердити',
  cancelLabel: 'Скасувати',
  danger: false,
  busy: false,
  error: null
})
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const cancelBtn = ref<HTMLButtonElement | null>(null)

function cancel() {
  if (!props.busy) emit('cancel')
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) cancel()
}

// Фокус на «Скасувати»: випадковий Enter не підтверджує небезпечну дію
watch(() => props.open, async (open) => {
  if (!open) return
  await nextTick()
  cancelBtn.value?.focus()
})

onMounted(() => window.addEventListener('keydown', onKey))
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <Transition name="confirm">
      <div v-if="open" class="backdrop" @click.self="cancel">
        <section class="dialog" role="alertdialog" aria-modal="true" :aria-label="title">
          <h2>{{ title }}</h2>
          <p v-if="message" class="message">{{ message }}</p>
          <slot />
          <div v-if="error" class="notice error" role="alert">{{ error }}</div>
          <div class="buttons">
            <button ref="cancelBtn" type="button" class="btn-secondary" :disabled="busy" @click="cancel">
              {{ cancelLabel }}
            </button>
            <button type="button" class="btn-primary" :class="{ danger }" :disabled="busy" @click="emit('confirm')">
              <span v-if="busy" class="spinner small" />
              {{ confirmLabel }}
            </button>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style lang="scss" scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 150;
  background: rgba(30, 22, 12, 0.42);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  font-family: var(--font-main);
  color: var(--charcoal);

  @media (min-width: 560px) { align-items: center; padding: 20px; }
}

.dialog {
  width: 100%;
  max-width: 440px;
  background: var(--cream);
  border-radius: 28px 28px 0 0;
  padding: 22px 20px calc(20px + env(safe-area-inset-bottom));
  box-shadow: 0 -10px 40px rgba(40, 30, 15, 0.25);
  display: flex;
  flex-direction: column;
  gap: 12px;

  @media (min-width: 560px) { border-radius: 24px; padding-bottom: 20px; }

  h2 { margin: 0; font-size: 19px; font-weight: 800; letter-spacing: -0.02em; }
  .message { margin: 0; font-size: 14px; line-height: 1.45; color: var(--charcoal-soft); }
}

.buttons {
  display: flex;
  gap: 10px;
  margin-top: 6px;
  button { flex: 1; min-height: 50px; }
}

.btn-primary.danger {
  background: linear-gradient(180deg, #D2554F 0%, #A6372F 100%);
}

.spinner.small { width: 14px; height: 14px; }

.confirm-enter-active, .confirm-leave-active { transition: background-color .2s; .dialog { transition: transform .22s ease, opacity .22s; } }
.confirm-enter-from, .confirm-leave-to {
  background-color: transparent;
  .dialog { transform: translateY(24px); opacity: 0; }
}
</style>
