import { CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../users/user.entity.js';
import { Device } from './device.entity.js';

/** Хто додав собі пристрій. Будь-хто з pairingCode; ролей немає. */
@Entity('device_users')
@Index('IDX_device_users_user_id', ['userId'])
export class DeviceUser {
  @PrimaryColumn({ name: 'device_id', type: 'uuid', primaryKeyConstraintName: 'PK_device_users' })
  deviceId: string;

  @PrimaryColumn({ name: 'user_id', type: 'uuid', primaryKeyConstraintName: 'PK_device_users' })
  userId: string;

  @ManyToOne(() => Device, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_id', foreignKeyConstraintName: 'FK_device_users_device_id' })
  device: Relation<Device>;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_device_users_user_id' })
  user: Relation<User>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
