/**
 * View User Profile Modal
 * Displays user profile information with sensitivity consciousness
 * Shows only appropriate public information based on user roles
 */

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { X, Mail, Calendar, School, Users, MapPin, Clock, Shield, GraduationCap, Phone } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { toast } from 'sonner';
import type { UserProfile } from '@/types/chat';
import type { MentorProfile } from '@/types/mentory';

interface ViewUserProfileProps {
  userId?: string;
  profile?: UserProfile;
  onClose: () => void;
}

function mentorSocialHref(platform: string, value: string): string {
  const input = value.trim();
  if (/^https:\/\//i.test(input)) return input;
  if (/^http:\/\//i.test(input)) return input.replace(/^http:/i, 'https:');
  const handle = input.replace(/^@/, '').replace(/^\//, '');
  if (!handle) return '';
  if (platform === 'whatsapp') return /^\+?[\d\s()-]+$/.test(input) ? `https://wa.me/${input.replace(/\D/g, '')}` : `https://wa.me/${handle}`;
  const urls: Record<string, string> = {
    instagram: `https://instagram.com/${handle}`,
    facebook: `https://facebook.com/${handle}`,
    tiktok: `https://tiktok.com/@${handle}`,
    youtube: `https://youtube.com/@${handle}`,
    snapchat: `https://snapchat.com/add/${handle}`,
    linkedin: `https://linkedin.com/in/${handle}`,
    reddit: `https://reddit.com/user/${handle}`,
    x: `https://x.com/${handle}`,
  };
  return urls[platform] || '';
}

/**
 * Modal component to view another user's profile
 * Fetches user data from Firestore and displays it with appropriate privacy controls
 */
export function ViewUserProfile({ userId, profile: initialProfile, onClose }: ViewUserProfileProps) {
  const [profile, setProfile] = useState<UserProfile | null>(initialProfile || null);
  const [mentorProfile, setMentorProfile] = useState<MentorProfile | null>(null);
  const [loading, setLoading] = useState(!initialProfile);

  useEffect(() => {
    if (initialProfile) {
      setLoading(false);
      return;
    }

    if (!userId) {
      setLoading(false);
      return;
    }

    const fetchUserProfile = async () => {
      try {
        const userDoc = await getDoc(doc(db, 'users', userId));

        if (userDoc.exists()) {
          const userData = userDoc.data();

          // Map user data to profile interface with privacy-conscious fields
          const userProfile: UserProfile = {
            id: userDoc.id,
            name: userData.fullName || userData.name || 'Unknown User',
            username: userData.username || '',
            email: userData.email || '', // Email shown conditionally
            avatar: userData.profilePicture || userData.profileImageUrl || '',
            bio: userData.bio || '',
            role: userData.role || 'student',
            joinedDate: userData.createdAt,
            courses: userData.courses || [],
            school: userData.school || userData.institution || '',
            class: userData.class || userData.grade || '',
            lastSeen: userData.lastSeen,
            isOnline: userData.isOnline || false,
            status: userData.status || '',
            location: userData.location || userData.school || ''
          };

          setProfile(userProfile);
        } else {
          toast.error('User profile not found');
          onClose();
        }
      } catch (error) {
        console.error('Error fetching user profile:', error);
        toast.error('Failed to load user profile');
        onClose();
      } finally {
        setLoading(false);
      }
    };

    fetchUserProfile();
  }, [userId, onClose, initialProfile]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    getDoc(doc(db, 'mentoryProfiles', userId)).then(snapshot => {
      if (!active) return;
      setMentorProfile(snapshot.exists() && snapshot.data().isPublished === true ? { ...snapshot.data(), ownerId: snapshot.id } as MentorProfile : null);
    }).catch(() => { if (active) setMentorProfile(null); });
    return () => { active = false; };
  }, [userId]);

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const formatDate = (date: any) => {
    if (!date) return 'Unknown';
    const dateObj = date.toDate ? date.toDate() : new Date(date);
    return dateObj.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const formatLastSeen = (lastSeen: any) => {
    if (!lastSeen) return 'Unknown';
    const lastSeenDate = lastSeen.toDate ? lastSeen.toDate() : new Date(lastSeen);
    const now = new Date();
    const diffMs = now.getTime() - lastSeenDate.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minutes ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} hours ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} days ago`;
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
        <Card className="w-full max-w-lg p-6 bg-white dark:bg-gray-900">
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        </Card>
      </div>
    );
  }

  if (!profile) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-lg bg-white dark:bg-gray-900 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between bg-gradient-to-r from-blue-50 to-purple-50 dark:from-gray-800 dark:to-gray-900">
          <h2 className="text-2xl font-bold">User Profile</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="rounded-full hover:bg-white/50"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Content - Scrollable */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Profile Header */}
          <div className="flex flex-col items-center mb-8">
            <div className="relative">
              <Avatar className="w-28 h-28 border-4 border-white dark:border-gray-800 shadow-xl">
                {(profile.avatar || mentorProfile?.profileImageUrl) && (
                  <AvatarImage src={profile.avatar || mentorProfile?.profileImageUrl || ''} alt={profile.name} className="object-cover" />
                )}
                <AvatarFallback className="bg-gradient-to-br from-blue-500 to-purple-500 text-white text-3xl font-bold">
                  {getInitials(profile.name)}
                </AvatarFallback>
              </Avatar>
              {profile.isOnline && (
                <div className="absolute bottom-2 right-2 w-6 h-6 bg-green-500 rounded-full border-4 border-white dark:border-gray-900"></div>
              )}
            </div>
            <h3 className="text-2xl font-bold mt-4 text-center">{profile.name}</h3>
            <p className="text-sm text-gray-500 capitalize flex items-center gap-2 mt-1">
              <Shield className="w-4 h-4" />
              {profile.role.replace('_', ' ')}
            </p>
            {profile.username && <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">@{profile.username.replace(/^@/, '')}</p>}
            {profile.status && (
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 italic">
                "{profile.status}"
              </p>
            )}
          </div>

          {/* Profile Information */}
          <div className="space-y-4">
            {/* Bio */}
            {profile.bio && (
              <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                <p className="text-sm text-gray-700 dark:text-gray-300">{profile.bio}</p>
              </div>
            )}

            {mentorProfile && (
              <section className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-[#f2f7f1] via-white to-[#f5f1fb] p-4 dark:border-slate-700 dark:from-slate-800 dark:via-slate-900 dark:to-[#252033]">
                <div className="flex items-center gap-2"><GraduationCap className="h-5 w-5 text-emerald-700 dark:text-emerald-300"/><h4 className="font-bold text-slate-900 dark:text-white">Mentor profile</h4></div>
                <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">{mentorProfile.headline}</p>
                <p className="mt-2 line-clamp-4 whitespace-pre-line text-xs leading-5 text-slate-600 dark:text-slate-300">{mentorProfile.biography}</p>
                {mentorProfile.expertise?.length > 0 && <><p className="mt-4 text-[10px] font-bold uppercase tracking-wider text-slate-500">Mentoring focus</p><div className="mt-2 flex flex-wrap gap-1.5">{mentorProfile.expertise.slice(0, 8).map(topic => <span key={topic} className="rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-700 shadow-sm dark:bg-slate-950 dark:text-slate-200">{topic}</span>)}</div></>}
                <div className="mt-4 grid grid-cols-3 gap-2 text-center"><div className="rounded-xl bg-white/80 p-2 dark:bg-slate-950/70"><strong className="block text-sm">{Number(mentorProfile.followerCount || 0)}</strong><span className="text-[9px] text-slate-500">Followers</span></div><div className="rounded-xl bg-white/80 p-2 dark:bg-slate-950/70"><strong className="block text-sm">{Number(mentorProfile.lessonsMade || 0)}</strong><span className="text-[9px] text-slate-500">Lessons</span></div><div className="rounded-xl bg-white/80 p-2 dark:bg-slate-950/70"><strong className="block text-sm">{Number(mentorProfile.videosPosted || 0)}</strong><span className="text-[9px] text-slate-500">Videos</span></div></div>
                {mentorProfile.mentoringMethods?.length ? <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-300"><strong className="text-slate-800 dark:text-slate-100">Ways to learn: </strong>{mentorProfile.mentoringMethods.slice(0, 4).join(' · ')}</p> : null}
                {mentorProfile.targetAudience?.length ? <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300"><strong className="text-slate-800 dark:text-slate-100">Supports: </strong>{mentorProfile.targetAudience.slice(0, 6).join(' · ')}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">{mentorProfile.location && <span className="inline-flex items-center gap-1 text-[10px] text-slate-500"><MapPin size={12}/>{mentorProfile.location}</span>}{typeof mentorProfile.experienceYears === 'number' && <span className="text-[10px] text-slate-500">{mentorProfile.experienceYears} years' experience</span>}</div>
                {mentorProfile.phoneNumber && <a href={`tel:${mentorProfile.phoneNumber.replace(/[^+\d]/g, '')}`} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-800 dark:border-slate-700 dark:bg-slate-950 dark:text-emerald-200"><Phone size={13}/>Call mentor</a>}
                {Object.entries(mentorProfile.socialLinks || {}).some(([, value]) => Boolean(value?.trim())) || mentorProfile.additionalLinks?.length ? <div className="mt-3 flex flex-wrap gap-2">{Object.entries(mentorProfile.socialLinks || {}).filter(([, value]) => Boolean(value?.trim())).map(([platform, value]) => { const href = mentorSocialHref(platform, value || ''); return href ? <a key={platform} href={href} target="_blank" rel="noreferrer" className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-semibold capitalize text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">{platform}</a> : null; })}{mentorProfile.additionalLinks?.map(link => /^https:\/\//i.test(link.url) ? <a key={`${link.label}:${link.url}`} href={link.url} target="_blank" rel="noreferrer" className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">{link.label}</a> : null)}</div> : null}
              </section>
            )}

            {/* Email - Show conditionally */}
            {profile.email && (
              <div className="flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg transition-colors">
                <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center">
                  <Mail className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-gray-500 dark:text-gray-400">Email</p>
                  <p className="text-sm font-medium truncate">{profile.email}</p>
                </div>
              </div>
            )}

            {/* School/Institution */}
            {profile.school && (
              <div className="flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg transition-colors">
                <div className="w-10 h-10 bg-purple-100 dark:bg-purple-900/30 rounded-full flex items-center justify-center">
                  <School className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                </div>
                <div className="flex-1">
                  <p className="text-xs text-gray-500 dark:text-gray-400">School</p>
                  <p className="text-sm font-medium">{profile.school}</p>
                </div>
              </div>
            )}

            {/* Class/Grade */}
            {profile.class && (
              <div className="flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg transition-colors">
                <div className="w-10 h-10 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center">
                  <Users className="w-5 h-5 text-green-600 dark:text-green-400" />
                </div>
                <div className="flex-1">
                  <p className="text-xs text-gray-500 dark:text-gray-400">Class</p>
                  <p className="text-sm font-medium">{profile.class}</p>
                </div>
              </div>
            )}

            {/* Location */}
            {profile.location && (
              <div className="flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg transition-colors">
                <div className="w-10 h-10 bg-orange-100 dark:bg-orange-900/30 rounded-full flex items-center justify-center">
                  <MapPin className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                </div>
                <div className="flex-1">
                  <p className="text-xs text-gray-500 dark:text-gray-400">Location</p>
                  <p className="text-sm font-medium">{profile.location}</p>
                </div>
              </div>
            )}

            {/* Courses */}
            {profile.courses && profile.courses.length > 0 && (
              <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">Enrolled Courses</p>
                <div className="flex flex-wrap gap-2">
                  {profile.courses.map((course, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs rounded-full"
                    >
                      {course}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Joined Date */}
            <div className="flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg transition-colors">
              <div className="w-10 h-10 bg-indigo-100 dark:bg-indigo-900/30 rounded-full flex items-center justify-center">
                <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div className="flex-1">
                <p className="text-xs text-gray-500 dark:text-gray-400">Member Since</p>
                <p className="text-sm font-medium">{formatDate(profile.joinedDate)}</p>
              </div>
            </div>

            {/* Last Seen */}
            {profile.lastSeen && (
              <div className="flex items-center gap-3 p-3 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg transition-colors">
                <div className="w-10 h-10 bg-gray-100 dark:bg-gray-700 rounded-full flex items-center justify-center">
                  <Clock className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                </div>
                <div className="flex-1">
                  <p className="text-xs text-gray-500 dark:text-gray-400">Last Seen</p>
                  <p className="text-sm font-medium">
                    {profile.isOnline ? 'Online now' : formatLastSeen(profile.lastSeen)}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900">
          <Button
            onClick={onClose}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white"
          >
            Close Profile
          </Button>
        </div>
      </Card>
    </div>
  );
}
