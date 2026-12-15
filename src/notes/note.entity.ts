import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { Device } from '../devices/device.entity.js';
import { User } from '../users/user.entity.js';

export const NOTE_STATUSES = ['pending', 'delivered', 'read'] as const;
/** pending — чекає синку; delivered — уже на магніті, не прочитано; read — прогорнуто кнопкою. */
export type NoteStatus = (typeof NOTE_STATUSES)[number];

@Entity('notes')
@Index('IDX_notes_device_id_created_at', ['deviceId', 'createdAt'])
export class Note {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_notes' })
  id: string;

  @Column({ name: 'device_id', type: 'uuid' })
  deviceId: string;

  @ManyToOne(() => Device, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id', foreignKeyConstraintName: 'FK_notes_device_id' })
  device: Relation<Device>;

  /** Хто надіслав; null — нотатки до міграції NoteAuthor або акаунт видалено. */
  @Column({ name: 'author_id', type: 'uuid', nullable: true })
  authorId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'author_id', foreignKeyConstraintName: 'FK_notes_author_id' })
  author?: Relation<User> | null;

  /** Чорний канал: 15000 байт (400x300, 1 bpp, MSB first) у Base64. */
  @Column({ name: 'black_b64', type: 'text' })
  blackB64: string;

  /** Червоний канал, той самий формат. */
  @Column({ name: 'red_b64', type: 'text' })
  redB64: string;

  /** Магніт уже завантажив нотатку (виставляється разом з deliveredAt). */
  @Column({ name: 'is_viewed', type: 'boolean', default: false })
  isViewed: boolean;

  /** Коли магніт уперше отримав нотатку (синк або пряме завантаження). */
  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt: Date | null;

  /** Коли нотатку прогорнули кнопкою на магніті; null — ще в черзі непрочитаних. */
  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  get status(): NoteStatus {
    if (this.readAt) return 'read';
    return this.deliveredAt ? 'delivered' : 'pending';
  }
}
