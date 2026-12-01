import { create } from 'zustand';
import { loadItem, removeItem, saveItem } from '../net/storage';
import { AVATARS } from '../theme/avatars';

interface ProfileState {
  nickname: string;
  avatar: string;
  loaded: boolean;
  setNickname(nickname: string): void;
  setAvatar(avatar: string): void;
}

/** Takma ad ve avatar cihazda hatırlanır; bir sonraki oda kurma/katılmada hazır gelir. */
export const useProfile = create<ProfileState>((set) => ({
  nickname: '',
  avatar: AVATARS[0]!.key,
  loaded: false,
  setNickname(nickname) {
    set({ nickname });
    void saveItem('gy.nickname', nickname);
  },
  setAvatar(avatar) {
    set({ avatar });
    void saveItem('gy.avatar', avatar);
  },
}));

export async function loadProfile() {
  const [nickname, avatar] = await Promise.all([loadItem('gy.nickname'), loadItem('gy.avatar')]);
  useProfile.setState((s) => ({
    nickname: nickname ?? s.nickname,
    avatar: avatar && AVATARS.some((a) => a.key === avatar) ? avatar : s.avatar,
    loaded: true,
  }));
}

/** "Verilerimi sil": cihazda saklanan takma ad ve avatarı unutur. */
export async function resetProfile() {
  await Promise.all([removeItem('gy.nickname'), removeItem('gy.avatar')]);
  useProfile.setState({ nickname: '', avatar: AVATARS[0]!.key });
}
