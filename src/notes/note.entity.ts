import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { Device } from '../devices/device.entity.js';
import { User } from '../users/user.entity.js';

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

  @Column({ name: 'is_viewed', type: 'boolean', default: false })
  isViewed: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
