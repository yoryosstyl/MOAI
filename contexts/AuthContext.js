'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { pb, fromRecord, errorText } from '@/lib/pb';

const AuthContext = createContext({});

export const useAuth = () => useContext(AuthContext);

const PRIVATE_BY_DEFAULT = { emailPublic: false, telephonePublic: false, locationPublic: false, websitePublic: false };

// The signed-in person's own record: it includes the private fields, which the
// server sends only to them.
const currentProfile = () => (pb.authStore.isValid ? fromRecord(pb.authStore.record) : null);

const toUser = (profile) =>
  profile && {
    uid: profile.uid,
    email: profile.email,
    displayName: profile.displayName,
    isAdmin: !!profile.isAdmin,
  };

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Renews the login and fetches the latest profile. Only a refusal by the
  // server signs the person out; a network problem does not.
  const refreshUserProfile = async () => {
    if (!pb.authStore.isValid) return;
    try {
      await pb.collection('users').authRefresh();
    } catch (error) {
      console.error('Error refreshing profile:', error);
      if ([401, 403, 404].includes(error?.status)) pb.authStore.clear();
    }
  };

  useEffect(() => {
    // An unchanged profile keeps the same objects: a background refresh, or
    // another open tab, must not reset a form the person is filling in.
    let shown;
    const apply = () => {
      const profile = currentProfile();
      const version = profile && `${profile.uid} ${profile.updatedAt?.getTime()} ${!!profile.isAdmin}`;
      if (version === shown) return;
      shown = version;
      setUser(toUser(profile));
      setUserProfile(profile);
    };
    apply();
    setLoading(false);
    const unsubscribe = pb.authStore.onChange(apply);
    refreshUserProfile();
    return unsubscribe;
  }, []);

  const attempt = async (what, action) => {
    try {
      await action();
      return { success: true };
    } catch (error) {
      console.error(`${what} error:`, error);
      return { success: false, error: errorText(error) };
    }
  };

  const login = (email, password) =>
    attempt('Login', () => pb.collection('users').authWithPassword(email, password));

  const signup = (email, password, displayName) =>
    attempt('Signup', async () => {
      await pb.collection('users').create({
        email,
        password,
        passwordConfirm: password,
        displayName,
        bio: '',
        privacy: PRIVATE_BY_DEFAULT,
      });
      await pb.collection('users').authWithPassword(email, password);
    });

  // The server fills in the name and photo of a new account from Google.
  const signInWithGoogle = () =>
    attempt('Google sign-in', () =>
      pb.collection('users').authWithOAuth2({ provider: 'google', createData: { privacy: PRIVATE_BY_DEFAULT } })
    );

  const logout = () => attempt('Logout', async () => pb.authStore.clear());

  const value = {
    user,
    userProfile,
    loading,
    signup,
    login,
    signInWithGoogle,
    logout,
    refreshUserProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
