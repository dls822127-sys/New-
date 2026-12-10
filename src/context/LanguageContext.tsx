import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Language = 'en' | 'hi';

export interface Translations {
  brandName: string;
  nav: {
    home: string;
    live: string;
    goLive: string;
    search: string;
    upload: string;
    profile: string;
    admin: string;
    signIn: string;
    explore: string;
    moderation: string;
    switchToLight: string;
    switchToDark: string;
    switchLanguage: string;
  };
  categories: Record<string, string>;
  reportReasons: Record<string, string>;
  home: {
    searchPlaceholder: string;
    sortLatest: string;
    sortPopular: string;
    sortLiked: string;
    latestUpload: string;
    watchNow: string;
    watchFallbackDesc: string;
    recentVideos: string;
    videoSingular: string;
    videoPlural: string;
    views: string;
    likes: string;
    tryAgain: string;
    emptyTitle: (cat: string) => string;
    emptySubtitle: string;
    viewAll: string;
    uploadVideo: string;
    liveNowHeading: string;
    watchingNow: (count: number) => string;
    goLiveCta: string;
    viewAllLive: string;
  };
  watch: {
    unavailableTitle: string;
    unavailableDesc: string;
    backToHome: string;
    removedNotice: string;
    reviewNotice: string;
    sourceUnavailable: string;
    share: string;
    edit: string;
    delete: string;
    report: string;
    showMore: string;
    showLess: string;
    noDescription: string;
    commentSingular: string;
    commentPlural: string;
    addCommentPlaceholder: string;
    signInCommentPlaceholder: string;
    cancel: string;
    commentAction: string;
    posting: string;
    noComments: string;
    upNext: string;
    noOtherVideos: string;
    shareTitle: string;
    shareSubtitle: string;
    copy: string;
    copied: string;
    reportTitle: string;
    selectReason: string;
    additionalDetails: string;
    reportPlaceholder: string;
    submitReport: string;
    submitting: string;
    editTitle: string;
    titleLabel: string;
    categoryLabel: string;
    descriptionLabel: string;
    saving: string;
    saveChanges: string;
    deleteTitle: string;
    deleteDesc: string;
    deleting: string;
    toastSignInLike: string;
    toastSignInComment: string;
    toastSignInReport: string;
    toastCopied: string;
    toastCopyFallback: string;
    toastCommentPosted: string;
    toastCommentRemoved: string;
    toastReportSubmitted: string;
    toastVideoUpdated: string;
    toastVideoDeleted: string;
  };
  upload: {
    authTitle: string;
    authDesc: string;
    authButton: string;
    pageTitle: string;
    pageSubtitle: string;
    dropTitle: string;
    dropSubtitle: string;
    chooseVideo: string;
    useFrame: string;
    thumbnailLabel: string;
    replaceImage: string;
    uploadCustomImage: string;
    thumbPlaceholder: string;
    titleLabel: string;
    titlePlaceholder: string;
    categoryLabel: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    uploadingProgress: string;
    pausedProgress: string;
    finalizing: string;
    pauseUpload: string;
    resumeUpload: string;
    cancelUpload: string;
    cancel: string;
    publish: string;
    publishing: string;
    wantLiveBanner: string;
    goLiveLink: string;
    chunkStatus: (chunk: number, total: number) => string;
    errInvalidVideo: string;
    errVideoSize: string;
    errThumbType: string;
    errThumbSize: string;
    errTitleShort: string;
    toastPublished: string;
    toastCancelled: string;
  };
  search: {
    heading: string;
    placeholder: string;
    button: string;
    sortLabelLatest: string;
    sortLabelPopular: string;
    sortLabelLiked: string;
    resultsFor: (count: number, query: string) => string;
    showingCount: (count: number) => string;
    emptyTitle: string;
    emptySubtitle: string;
    reset: string;
  };
  profile: {
    notFoundTitle: string;
    notFoundDesc: string;
    returnHome: string;
    joined: string;
    upload: string;
    editProfile: string;
    admin: string;
    signOut: string;
    yourVideos: string;
    videos: string;
    total: string;
    emptyOwnerTitle: string;
    emptyVisitorTitle: string;
    emptyOwnerDesc: string;
    emptyVisitorDesc: string;
    uploadVideo: string;
    statusLabel: string;
    statusPublished: string;
    statusRemoved: string;
    statusReview: string;
    manage: string;
    delete: string;
    editModalTitle: string;
    changePhoto: string;
    photoHint: string;
    displayNameLabel: string;
    bioLabel: string;
    bioPlaceholder: string;
    cancel: string;
    saveChanges: string;
    saving: string;
    deleteConfirmTitle: (title: string) => string;
    deleteConfirmDesc: string;
    deleting: string;
    toastSignedOut: string;
    toastProfileUpdated: string;
    toastVideoDeleted: string;
    toastPhotoType: string;
    toastPhotoSize: string;
  };
  auth: {
    alreadySignedIn: string;
    signedInAs: (name: string, username: string) => string;
    goToProfile: string;
    exploreVideos: string;
    heroTitle: string;
    heroDesc: string;
    tabSignIn: string;
    tabCreateAccount: string;
    welcomeBack: string;
    createTitle: string;
    signInSub: string;
    createSub: string;
    identifierLabel: string;
    identifierPlaceholder: string;
    displayNameLabel: string;
    usernameLabel: string;
    usernameHint: string;
    emailLabel: string;
    passwordLabel: string;
    passwordPlaceholderLogin: string;
    passwordPlaceholderRegister: string;
    signingIn: string;
    creatingAccount: string;
    toastWelcomeBack: (name: string) => string;
    toastAccountCreated: (name: string) => string;
  };
  admin: {
    panelTitle: string;
    signInRequiredDesc: string;
    signInBtn: string;
    claimTitle: string;
    verifyTitle: string;
    claimDesc: string;
    verifyDesc: string;
    choosePasscode: string;
    enterPasscode: string;
    passcodePlaceholder: string;
    verifying: string;
    claimBtn: string;
    unlockBtn: string;
    subtitle: string;
    refresh: string;
    refreshing: string;
    kpiUsers: string;
    kpiSuspended: (n: number) => string;
    kpiPublished: string;
    kpiRemoved: (n: number) => string;
    kpiOpenReports: string;
    kpiTotalReports: (n: number) => string;
    kpiTotalViews: string;
    kpiComments: (n: number) => string;
    tabReports: (n: number) => string;
    tabVideos: (n: number) => string;
    tabUsers: (n: number) => string;
    noReportsTitle: string;
    noReportsDesc: string;
    statusOpen: string;
    statusResolved: string;
    statusDismissed: string;
    creatorLabel: string;
    reportedByLabel: string;
    unknown: string;
    videoStatusLabel: string;
    removeVideo: string;
    resolve: string;
    dismiss: string;
    colVideo: string;
    colCreator: string;
    colViews: string;
    colReports: string;
    colStatus: string;
    colActions: string;
    colUser: string;
    colEmail: string;
    colRole: string;
    published: string;
    removed: string;
    review: string;
    hide: string;
    restore: string;
    you: string;
    roleUser: string;
    roleCreator: string;
    roleAdmin: string;
    active: string;
    suspended: string;
    suspend: string;
    reactivate: string;
    tabStreams: (n: number) => string;
    liveStatusLive: string;
    liveStatusEnded: string;
    liveStatusRemoved: string;
    endStream: string;
    removeStream: string;
    noStreamsTitle: string;
  };
  live: {
    directoryTitle: string;
    directorySubtitle: string;
    liveNowBadge: string;
    endedBadge: string;
    activeStreamsHeading: string;
    recentReplaysHeading: string;
    noActiveTitle: string;
    noActiveDesc: string;
    goLiveButton: string;
    watchReplay: string;
    viewersCount: (count: number) => string;
    peakViewersCount: (count: number) => string;
    studioTitle: string;
    studioSubtitle: string;
    signInToStreamTitle: string;
    signInToStreamDesc: string;
    sourceLabel: string;
    sourceCamera: string;
    sourceScreen: string;
    sourceVideoFile: string;
    chooseBroadcastFile: string;
    cameraPrompt: string;
    screenPrompt: string;
    filePrompt: string;
    previewReady: string;
    titleLabel: string;
    titlePlaceholder: string;
    categoryLabel: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    thumbnailLabel: string;
    saveRecordingLabel: string;
    saveRecordingHint: string;
    startLiveBtn: string;
    startingLive: string;
    endLiveBtn: string;
    endingLive: string;
    muteMic: string;
    unmuteMic: string;
    pauseCam: string;
    resumeCam: string;
    liveChatHeading: string;
    chatPlaceholder: string;
    signInChatPlaceholder: string;
    sendChat: string;
    noChatYet: string;
    connectingStream: string;
    bufferingStream: string;
    streamEndedTitle: string;
    streamEndedDesc: string;
    streamUnavailableTitle: string;
    streamUnavailableDesc: string;
    tapToUnmute: string;
    shareStreamTitle: string;
    shareStreamSubtitle: string;
    toastLiveStarted: string;
    toastLiveEnded: string;
    toastReplaySaved: string;
    toastMediaError: string;
  };
  pwa: {
    installButton: string;
    guideTitle: string;
    guideSubtitle: string;
    androidTitle: string;
    androidSteps: string;
    iosTitle: string;
    iosSteps: string;
    desktopTitle: string;
    desktopSteps: string;
    close: string;
    offlineBanner: string;
  };
}

const EN: Translations = {
  brandName: 'DostBook',
  nav: {
    home: 'Home',
    live: 'Live',
    goLive: 'Go live',
    search: 'Search',
    upload: 'Upload',
    profile: 'Profile',
    admin: 'Admin',
    signIn: 'Sign in',
    explore: 'Explore',
    moderation: 'Moderation',
    switchToLight: 'Switch to light mode',
    switchToDark: 'Switch to dark mode',
    switchLanguage: 'Switch language to Hindi',
  },
  categories: {
    All: 'All',
    'Film & Travel': 'Film & Travel',
    Outdoors: 'Outdoors',
    Music: 'Music',
    'Food & Craft': 'Food & Craft',
    Technology: 'Technology',
    Education: 'Education',
    Sports: 'Sports',
    Gaming: 'Gaming',
    General: 'General',
  },
  reportReasons: {
    'Spam or misleading': 'Spam or misleading',
    'Harassment or hate speech': 'Harassment or hate speech',
    'Inappropriate content': 'Inappropriate content',
    'Copyright concern': 'Copyright concern',
    'Dangerous acts': 'Dangerous acts',
    Other: 'Other',
  },
  home: {
    searchPlaceholder: 'Search videos or creators',
    sortLatest: 'Latest',
    sortPopular: 'Most viewed',
    sortLiked: 'Most liked',
    latestUpload: 'Latest upload',
    watchNow: 'Watch now',
    watchFallbackDesc: 'Watch the full video on DostBook.',
    recentVideos: 'Recent videos',
    videoSingular: 'video',
    videoPlural: 'videos',
    views: 'views',
    likes: 'likes',
    tryAgain: 'Try again',
    emptyTitle: (cat) => `No videos in ${cat} yet`,
    emptySubtitle: 'Be the first creator to publish a video in this category.',
    viewAll: 'View all',
    uploadVideo: 'Upload video',
    liveNowHeading: 'Live now',
    watchingNow: (count) => `${count.toLocaleString()} watching`,
    goLiveCta: 'Go live',
    viewAllLive: 'All live streams',
  },
  watch: {
    unavailableTitle: 'Video unavailable',
    unavailableDesc: 'This video may have been removed or the link is incorrect.',
    backToHome: 'Back to Home',
    removedNotice: 'Status: Removed by moderator — only visible to the owner and administrators.',
    reviewNotice: 'Status: Under review — only visible to the owner and administrators.',
    sourceUnavailable: 'Video source unavailable',
    share: 'Share',
    edit: 'Edit',
    delete: 'Delete',
    report: 'Report',
    showMore: 'Show more',
    showLess: 'Show less',
    noDescription: 'No description provided.',
    commentSingular: 'Comment',
    commentPlural: 'Comments',
    addCommentPlaceholder: 'Add a comment...',
    signInCommentPlaceholder: 'Sign in to join the conversation...',
    cancel: 'Cancel',
    commentAction: 'Comment',
    posting: 'Posting...',
    noComments: 'No comments yet. Start the discussion above.',
    upNext: 'Up next',
    noOtherVideos: 'No other videos available yet.',
    shareTitle: 'Share video',
    shareSubtitle: 'Copy this unique link to share directly to this video.',
    copy: 'Copy',
    copied: 'Copied',
    reportTitle: 'Report video',
    selectReason: 'Select a reason',
    additionalDetails: 'Additional details (optional)',
    reportPlaceholder: 'Share helpful context for moderators...',
    submitReport: 'Submit report',
    submitting: 'Submitting...',
    editTitle: 'Edit video details',
    titleLabel: 'Title',
    categoryLabel: 'Category',
    descriptionLabel: 'Description',
    saving: 'Saving...',
    saveChanges: 'Save changes',
    deleteTitle: 'Delete video?',
    deleteDesc: 'This permanently removes the video, likes, and comments. This action cannot be undone.',
    deleting: 'Deleting...',
    toastSignInLike: 'Sign in to like videos.',
    toastSignInComment: 'Sign in to post a comment.',
    toastSignInReport: 'Sign in to report a video.',
    toastCopied: 'Video link copied to clipboard.',
    toastCopyFallback: 'Select and copy the link shown in the box.',
    toastCommentPosted: 'Comment posted.',
    toastCommentRemoved: 'Comment removed.',
    toastReportSubmitted: 'Report submitted for administrator review.',
    toastVideoUpdated: 'Video details updated.',
    toastVideoDeleted: 'Video deleted.',
  },
  upload: {
    authTitle: 'Sign in to upload videos',
    authDesc: 'Create a free account to share videos from your phone or computer, add custom thumbnails, and manage your channel.',
    authButton: 'Sign in or create account',
    pageTitle: 'Upload video',
    pageSubtitle: 'Supports short clips and long 1h, 2h, 3h, or 24h+ videos (MP4, WebM, MOV, MKV, OGG up to 20 GB) via resumable chunked upload.',
    dropTitle: 'Select or drop a video file',
    dropSubtitle: 'Up to 20 GB · 1h to 24h+ duration supported',
    chooseVideo: 'Choose video',
    useFrame: 'Use frame',
    thumbnailLabel: 'Thumbnail',
    replaceImage: 'Replace image',
    uploadCustomImage: 'Upload custom image',
    thumbPlaceholder: 'Auto-captured or upload JPG/PNG',
    titleLabel: 'Title',
    titlePlaceholder: 'Give your video a clear, descriptive title',
    categoryLabel: 'Category',
    descriptionLabel: 'Description',
    descriptionPlaceholder: 'Tell viewers what your video is about...',
    uploadingProgress: 'Uploading video in chunks...',
    pausedProgress: 'Upload paused',
    finalizing: 'Finalizing video...',
    pauseUpload: 'Pause',
    resumeUpload: 'Resume',
    cancelUpload: 'Cancel upload',
    cancel: 'Cancel',
    publish: 'Publish video',
    publishing: 'Publishing...',
    wantLiveBanner: 'Want to broadcast in real time instead?',
    goLiveLink: 'Go Live now',
    chunkStatus: (chunk, total) => `Part ${chunk} of ${total}`,
    errInvalidVideo: 'Please select a valid video file (MP4, WebM, MOV, MKV, or OGG).',
    errVideoSize: 'Video exceeds the 20 GB limit.',
    errThumbType: 'Thumbnail must be JPG, PNG, or WebP.',
    errThumbSize: 'Thumbnail must be under 5 MB.',
    errTitleShort: 'Title must be at least 3 characters.',
    toastPublished: 'Video published successfully.',
    toastCancelled: 'Upload cancelled.',
  },
  search: {
    heading: 'Search videos',
    placeholder: 'Search by video title, topic, or creator...',
    button: 'Search',
    sortLabelLatest: 'Sort: Latest',
    sortLabelPopular: 'Sort: Most viewed',
    sortLabelLiked: 'Sort: Most liked',
    resultsFor: (count, query) =>
      `${count} ${count === 1 ? 'result' : 'results'} for "${query}"`,
    showingCount: (count) => `Showing ${count} ${count === 1 ? 'video' : 'videos'}`,
    emptyTitle: 'No matching videos found',
    emptySubtitle: 'Try a different keyword or reset the category filter.',
    reset: 'Reset search',
  },
  profile: {
    notFoundTitle: 'Creator not found',
    notFoundDesc: 'We could not find a channel with that username.',
    returnHome: 'Return home',
    joined: 'Joined',
    upload: 'Upload',
    editProfile: 'Edit profile',
    admin: 'Admin',
    signOut: 'Sign out',
    yourVideos: 'Your videos',
    videos: 'Videos',
    total: 'total',
    emptyOwnerTitle: 'You have not uploaded any videos yet',
    emptyVisitorTitle: 'No videos uploaded yet',
    emptyOwnerDesc: 'Share your first video from your phone or computer.',
    emptyVisitorDesc: 'Check back later for new uploads from this creator.',
    uploadVideo: 'Upload video',
    statusLabel: 'Status:',
    statusPublished: 'Published',
    statusRemoved: 'Removed',
    statusReview: 'Under review',
    manage: 'Manage',
    delete: 'Delete',
    editModalTitle: 'Edit profile',
    changePhoto: 'Change photo',
    photoHint: 'JPG, PNG, or WebP · Max 5 MB',
    displayNameLabel: 'Display name',
    bioLabel: 'Bio',
    bioPlaceholder: 'Tell viewers what you create...',
    cancel: 'Cancel',
    saveChanges: 'Save changes',
    saving: 'Saving...',
    deleteConfirmTitle: (title) => `Delete "${title}"?`,
    deleteConfirmDesc: 'This permanently removes the video file, likes, and comments.',
    deleting: 'Deleting...',
    toastSignedOut: 'Signed out.',
    toastProfileUpdated: 'Profile updated.',
    toastVideoDeleted: 'Video deleted.',
    toastPhotoType: 'Profile photo must be JPG, PNG, or WebP.',
    toastPhotoSize: 'Profile photo must be under 5 MB.',
  },
  auth: {
    alreadySignedIn: 'You are signed in',
    signedInAs: (name, username) => `Signed in as ${name} (@${username}).`,
    goToProfile: 'Go to profile',
    exploreVideos: 'Explore videos',
    heroTitle: 'Share your stories with the world',
    heroDesc:
      'Upload directly from your phone or computer, build your creator channel, and connect with viewers through likes and comments.',
    tabSignIn: 'Sign in',
    tabCreateAccount: 'Create account',
    welcomeBack: 'Welcome back',
    createTitle: 'Create your account',
    signInSub: 'Sign in with your email or username.',
    createSub: 'Start uploading and interacting in under a minute.',
    identifierLabel: 'Email or username',
    identifierPlaceholder: 'you@example.com or yourhandle',
    displayNameLabel: 'Display name',
    usernameLabel: 'Username',
    usernameHint: 'Letters, numbers, and underscores only.',
    emailLabel: 'Email address',
    passwordLabel: 'Password',
    passwordPlaceholderLogin: 'Enter password',
    passwordPlaceholderRegister: 'At least 8 characters',
    signingIn: 'Signing in...',
    creatingAccount: 'Creating account...',
    toastWelcomeBack: (name) => `Welcome back, ${name}.`,
    toastAccountCreated: (name) => `Account created. Welcome, ${name}.`,
  },
  admin: {
    panelTitle: 'Admin Panel',
    signInRequiredDesc:
      'Sign in first to access moderation tools, user management, and abuse reports.',
    signInBtn: 'Sign in',
    claimTitle: 'Set up first administrator',
    verifyTitle: 'Verify administrator access',
    claimDesc:
      'No administrator passcode has been configured yet. Create a strong passcode (at least 8 characters) to claim admin access for your account. This one-time setup locks immediately after claiming.',
    verifyDesc:
      'Enter the server administrator passcode to unlock moderation controls for your account.',
    choosePasscode: 'Choose admin passcode',
    enterPasscode: 'Admin passcode',
    passcodePlaceholder: 'Minimum 8 characters',
    verifying: 'Verifying...',
    claimBtn: 'Claim admin access',
    unlockBtn: 'Unlock admin panel',
    subtitle: 'Manage registered users, uploaded videos, and community reports.',
    refresh: 'Refresh data',
    refreshing: 'Refreshing...',
    kpiUsers: 'Registered users',
    kpiSuspended: (n) => `${n} suspended`,
    kpiPublished: 'Published videos',
    kpiRemoved: (n) => `${n} removed`,
    kpiOpenReports: 'Open reports',
    kpiTotalReports: (n) => `${n} total filed`,
    kpiTotalViews: 'Total video views',
    kpiComments: (n) => `${n} comments`,
    tabReports: (n) => `Reports (${n})`,
    tabVideos: (n) => `Videos (${n})`,
    tabUsers: (n) => `Users (${n})`,
    noReportsTitle: 'No reports to review',
    noReportsDesc: 'When viewers flag a video for spam or abuse, it will appear here.',
    statusOpen: 'Open',
    statusResolved: 'Resolved',
    statusDismissed: 'Dismissed',
    creatorLabel: 'Creator:',
    reportedByLabel: 'Reported by:',
    unknown: 'Unknown',
    videoStatusLabel: 'Video status:',
    removeVideo: 'Remove video',
    resolve: 'Resolve',
    dismiss: 'Dismiss',
    colVideo: 'Video',
    colCreator: 'Creator',
    colViews: 'Views',
    colReports: 'Reports',
    colStatus: 'Status',
    colActions: 'Actions',
    colUser: 'User',
    colEmail: 'Email',
    colRole: 'Role',
    published: 'Published',
    removed: 'Removed',
    review: 'Review',
    hide: 'Hide',
    restore: 'Restore',
    you: '(You)',
    roleUser: 'User',
    roleCreator: 'Creator',
    roleAdmin: 'Admin',
    active: 'Active',
    suspended: 'Suspended',
    suspend: 'Suspend',
    reactivate: 'Reactivate',
    tabStreams: (n) => `Live Streams (${n})`,
    liveStatusLive: 'Live',
    liveStatusEnded: 'Ended',
    liveStatusRemoved: 'Removed',
    endStream: 'End stream',
    removeStream: 'Remove',
    noStreamsTitle: 'No live streams recorded yet',
  },
  live: {
    directoryTitle: 'Live Streams',
    directorySubtitle: 'Watch real-time broadcasts or start your own live stream from camera, screen, or video file.',
    liveNowBadge: 'LIVE',
    endedBadge: 'Ended',
    activeStreamsHeading: 'Streaming right now',
    recentReplaysHeading: 'Recent broadcasts',
    noActiveTitle: 'No one is live right now',
    noActiveDesc: 'Start a live stream with your camera, screen share, or video file.',
    goLiveButton: 'Go Live',
    watchReplay: 'Watch replay',
    viewersCount: (count) => `${count.toLocaleString()} ${count === 1 ? 'viewer' : 'viewers'}`,
    peakViewersCount: (count) => `Peak ${count.toLocaleString()} viewers`,
    studioTitle: 'Live Broadcast Studio',
    studioSubtitle: 'Stream directly from your camera, share your screen, or broadcast a local video file with live chat.',
    signInToStreamTitle: 'Sign in to go live',
    signInToStreamDesc: 'Create a free account or sign in to start a live broadcast and chat with viewers.',
    sourceLabel: 'Broadcast source',
    sourceCamera: 'Camera & Mic',
    sourceScreen: 'Screen Share',
    sourceVideoFile: 'Video File',
    chooseBroadcastFile: 'Choose video file to broadcast live',
    cameraPrompt: 'Click "Camera & Mic" to preview your webcam and microphone.',
    screenPrompt: 'Click "Screen Share" to pick a window or screen to stream.',
    filePrompt: 'Select any MP4 or WebM file on your device to stream it live.',
    previewReady: 'Preview ready',
    titleLabel: 'Stream title',
    titlePlaceholder: 'What are you streaming today?',
    categoryLabel: 'Category',
    descriptionLabel: 'Stream description',
    descriptionPlaceholder: 'Share details or schedule for your viewers...',
    thumbnailLabel: 'Stream cover image (optional)',
    saveRecordingLabel: 'Save replay video automatically after stream ends',
    saveRecordingHint: 'When enabled, viewers can watch the recorded broadcast like a normal video afterward.',
    startLiveBtn: 'Start Live Stream',
    startingLive: 'Starting stream...',
    endLiveBtn: 'End Live Stream',
    endingLive: 'Ending...',
    muteMic: 'Mute mic',
    unmuteMic: 'Unmute mic',
    pauseCam: 'Pause video',
    resumeCam: 'Resume video',
    liveChatHeading: 'Live chat',
    chatPlaceholder: 'Send a message to chat...',
    signInChatPlaceholder: 'Sign in to join live chat...',
    sendChat: 'Send',
    noChatYet: 'Welcome to live chat. Say hello!',
    connectingStream: 'Connecting to live stream...',
    bufferingStream: 'Waiting for broadcaster video frames...',
    streamEndedTitle: 'This live broadcast has ended',
    streamEndedDesc: 'Thank you for watching.',
    streamUnavailableTitle: 'Live stream unavailable',
    streamUnavailableDesc: 'This stream could not be found or was removed.',
    tapToUnmute: 'Tap to unmute audio',
    shareStreamTitle: 'Share live stream',
    shareStreamSubtitle: 'Copy this link to invite viewers to watch live.',
    toastLiveStarted: 'You are now live!',
    toastLiveEnded: 'Live stream ended.',
    toastReplaySaved: 'Live replay saved as a video!',
    toastMediaError: 'Could not access media source. Check browser permissions or try Screen Share / Video File.',
  },
  pwa: {
    installButton: 'Install App',
    guideTitle: 'Install DostBook on any device',
    guideSubtitle: 'Works as a fast app on Android, iPhone/iPad, Laptop, and PC.',
    androidTitle: 'Android (Chrome / Edge)',
    androidSteps: 'Open the browser menu (⋮) and tap "Install app" or "Add to Home screen".',
    iosTitle: 'iPhone / iPad (Safari)',
    iosSteps: 'Tap the Share button in Safari, scroll down, and tap "Add to Home Screen".',
    desktopTitle: 'Laptop & PC (Chrome / Edge)',
    desktopSteps: 'Click the Install icon on the right side of the address bar, or open menu → "Install DostBook".',
    close: 'Got it',
    offlineBanner: 'Offline mode — showing cached app interface',
  },
};

const HI: Translations = {
  brandName: 'DostBook',
  nav: {
    home: 'होम',
    live: 'लाइव',
    goLive: 'लाइव जाएँ',
    search: 'खोजें',
    upload: 'अपलोड',
    profile: 'प्रोफ़ाइल',
    admin: 'एडमिन',
    signIn: 'साइन इन',
    explore: 'एक्सप्लोर',
    moderation: 'मॉडरेशन',
    switchToLight: 'लाइट मोड पर जाएँ',
    switchToDark: 'डार्क मोड पर जाएँ',
    switchLanguage: 'भाषा बदलकर अंग्रेज़ी करें',
  },
  categories: {
    All: 'सभी',
    'Film & Travel': 'फ़िल्म और यात्रा',
    Outdoors: 'प्रकृति और आउटडोर',
    Music: 'संगीत',
    'Food & Craft': 'खाना और कला',
    Technology: 'तकनीक',
    Education: 'शिक्षा',
    Sports: 'खेल',
    Gaming: 'गेमिंग',
    General: 'सामान्य',
  },
  reportReasons: {
    'Spam or misleading': 'स्पैम या भ्रामक सामग्री',
    'Harassment or hate speech': 'उत्पीड़न या घृणास्पद भाषा',
    'Inappropriate content': 'अनुचित सामग्री',
    'Copyright concern': 'कॉपीराइट समस्या',
    'Dangerous acts': 'खतरनाक गतिविधियाँ',
    Other: 'अन्य',
  },
  home: {
    searchPlaceholder: 'वीडियो या क्रिएटर खोजें',
    sortLatest: 'नवीनतम',
    sortPopular: 'सर्वाधिक देखे गए',
    sortLiked: 'सर्वाधिक पसंद किए गए',
    latestUpload: 'नया अपलोड',
    watchNow: 'अभी देखें',
    watchFallbackDesc: 'DostBook पर पूरा वीडियो देखें।',
    recentVideos: 'हाल के वीडियो',
    videoSingular: 'वीडियो',
    videoPlural: 'वीडियो',
    views: 'व्यूज़',
    likes: 'लाइक्स',
    tryAgain: 'पुनः प्रयास करें',
    emptyTitle: (cat) => `${cat} श्रेणी में अभी कोई वीडियो नहीं है`,
    emptySubtitle: 'इस श्रेणी में पहला वीडियो प्रकाशित करने वाले क्रिएटर बनें।',
    viewAll: 'सभी देखें',
    uploadVideo: 'वीडियो अपलोड करें',
    liveNowHeading: 'अभी लाइव',
    watchingNow: (count) => `${count.toLocaleString()} देख रहे हैं`,
    goLiveCta: 'लाइव जाएँ',
    viewAllLive: 'सभी लाइव देखें',
  },
  watch: {
    unavailableTitle: 'वीडियो उपलब्ध नहीं है',
    unavailableDesc: 'यह वीडियो हटाया जा चुका है या लिंक गलत है।',
    backToHome: 'होम पर वापस जाएँ',
    removedNotice: 'स्थिति: मॉडरेटर द्वारा हटाया गया — यह केवल मालिक और एडमिन को दिखता है।',
    reviewNotice: 'स्थिति: समीक्षाधीन — यह केवल मालिक और एडमिन को दिखता है।',
    sourceUnavailable: 'वीडियो स्रोत उपलब्ध नहीं है',
    share: 'शेयर',
    edit: 'एडिट',
    delete: 'डिलीट',
    report: 'रिपोर्ट',
    showMore: 'और देखें',
    showLess: 'कम दिखाएँ',
    noDescription: 'कोई विवरण नहीं दिया गया है।',
    commentSingular: 'कमेंट',
    commentPlural: 'कमेंट्स',
    addCommentPlaceholder: 'अपना कमेंट लिखें...',
    signInCommentPlaceholder: 'चर्चा में शामिल होने के लिए साइन इन करें...',
    cancel: 'रद्द करें',
    commentAction: 'कमेंट करें',
    posting: 'पोस्ट हो रहा है...',
    noComments: 'अभी कोई कमेंट नहीं है। ऊपर पहला कमेंट लिखें।',
    upNext: 'आगे देखें',
    noOtherVideos: 'अभी कोई अन्य वीडियो उपलब्ध नहीं है।',
    shareTitle: 'वीडियो शेयर करें',
    shareSubtitle: 'इस वीडियो को सीधे शेयर करने के लिए यह यूनिक लिंक कॉपी करें।',
    copy: 'कॉपी करें',
    copied: 'कॉपी हो गया',
    reportTitle: 'वीडियो रिपोर्ट करें',
    selectReason: 'कारण चुनें',
    additionalDetails: 'अतिरिक्त जानकारी (वैकल्पिक)',
    reportPlaceholder: 'मॉडरेटर्स के लिए उपयोगी जानकारी लिखें...',
    submitReport: 'रिपोर्ट भेजें',
    submitting: 'भेजा जा रहा है...',
    editTitle: 'वीडियो विवरण बदलें',
    titleLabel: 'शीर्षक',
    categoryLabel: 'श्रेणी',
    descriptionLabel: 'विवरण',
    saving: 'सेव हो रहा है...',
    saveChanges: 'बदलाव सेव करें',
    deleteTitle: 'वीडियो डिलीट करें?',
    deleteDesc: 'इससे वीडियो, लाइक्स और सभी कमेंट्स स्थायी रूप से हट जाएँगे। इसे वापस नहीं लाया जा सकता।',
    deleting: 'हटाया जा रहा है...',
    toastSignInLike: 'वीडियो लाइक करने के लिए साइन इन करें।',
    toastSignInComment: 'कमेंट करने के लिए साइन इन करें।',
    toastSignInReport: 'रिपोर्ट करने के लिए साइन इन करें।',
    toastCopied: 'वीडियो लिंक क्लिपबोर्ड पर कॉपी हो गया।',
    toastCopyFallback: 'बॉक्स में दिख रहा लिंक चुनकर कॉपी करें।',
    toastCommentPosted: 'कमेंट पोस्ट हो गया।',
    toastCommentRemoved: 'कमेंट हटा दिया गया।',
    toastReportSubmitted: 'रिपोर्ट एडमिन समीक्षा के लिए भेज दी गई।',
    toastVideoUpdated: 'वीडियो विवरण अपडेट हो गया।',
    toastVideoDeleted: 'वीडियो डिलीट हो गया।',
  },
  upload: {
    authTitle: 'वीडियो अपलोड करने के लिए साइन इन करें',
    authDesc: 'फ़ोन या कंप्यूटर से वीडियो शेयर करने, कस्टम थंबनेल जोड़ने और अपना चैनल मैनेज करने के लिए मुफ्त अकाउंट बनाएँ।',
    authButton: 'साइन इन या अकाउंट बनाएँ',
    pageTitle: 'वीडियो अपलोड करें',
    pageSubtitle: '1 घंटे, 2 घंटे, 3 घंटे या 24+ घंटे तक के लंबे वीडियो भी (20 GB तक MP4, WebM, MOV, MKV या OGG) चंक्ड अपलोड से आसानी से डालें।',
    dropTitle: 'वीडियो फ़ाइल चुनें या यहाँ ड्रॉप करें',
    dropSubtitle: 'अधिकतम 20 GB · 1 से 24+ घंटे के वीडियो समर्थित',
    chooseVideo: 'वीडियो चुनें',
    useFrame: 'यह फ़्रेम लें',
    thumbnailLabel: 'थंबनेल',
    replaceImage: 'इमेज बदलें',
    uploadCustomImage: 'कस्टम इमेज अपलोड करें',
    thumbPlaceholder: 'ऑटो-कैप्चर या JPG/PNG अपलोड करें',
    titleLabel: 'शीर्षक',
    titlePlaceholder: 'अपने वीडियो को स्पष्ट शीर्षक दें',
    categoryLabel: 'श्रेणी',
    descriptionLabel: 'विवरण',
    descriptionPlaceholder: 'दर्शकों को बताएँ कि यह वीडियो किस बारे में है...',
    uploadingProgress: 'वीडियो भागों में अपलोड हो रहा है...',
    pausedProgress: 'अपलोड रोका गया (पॉज़)',
    finalizing: 'वीडियो तैयार हो रहा है...',
    pauseUpload: 'रोकें',
    resumeUpload: 'जारी रखें',
    cancelUpload: 'अपलोड रद्द करें',
    cancel: 'रद्द करें',
    publish: 'वीडियो प्रकाशित करें',
    publishing: 'प्रकाशित हो रहा है...',
    wantLiveBanner: 'क्या आप सीधे लाइव स्ट्रीम करना चाहते हैं?',
    goLiveLink: 'अभी लाइव जाएँ',
    chunkStatus: (chunk, total) => `भाग ${chunk} / ${total}`,
    errInvalidVideo: 'कृपया सही वीडियो फ़ाइल चुनें (MP4, WebM, MOV, MKV या OGG)।',
    errVideoSize: 'वीडियो का आकार 20 GB की सीमा से अधिक है।',
    errThumbType: 'थंबनेल JPG, PNG या WebP होना चाहिए।',
    errThumbSize: 'थंबनेल 5 MB से कम होना चाहिए।',
    errTitleShort: 'शीर्षक कम से कम 3 अक्षरों का होना चाहिए।',
    toastPublished: 'वीडियो सफलतापूर्वक प्रकाशित हो गया।',
    toastCancelled: 'अपलोड रद्द कर दिया गया।',
  },
  search: {
    heading: 'वीडियो खोजें',
    placeholder: 'वीडियो का शीर्षक, विषय या क्रिएटर खोजें...',
    button: 'खोजें',
    sortLabelLatest: 'क्रम: नवीनतम',
    sortLabelPopular: 'क्रम: सर्वाधिक देखे गए',
    sortLabelLiked: 'क्रम: सर्वाधिक पसंद किए गए',
    resultsFor: (count, query) => `"${query}" के लिए ${count} परिणाम`,
    showingCount: (count) => `कुल ${count} वीडियो दिखाए जा रहे हैं`,
    emptyTitle: 'कोई मिलता-जुलता वीडियो नहीं मिला',
    emptySubtitle: 'कोई दूसरा शब्द खोजें या श्रेणी फ़िल्टर रीसेट करें।',
    reset: 'खोज रीसेट करें',
  },
  profile: {
    notFoundTitle: 'क्रिएटर नहीं मिला',
    notFoundDesc: 'इस यूज़रनेम का कोई चैनल नहीं मिला।',
    returnHome: 'होम पर लौटें',
    joined: 'शामिल हुए',
    upload: 'अपलोड',
    editProfile: 'प्रोफ़ाइल एडिट',
    admin: 'एडमिन',
    signOut: 'साइन आउट',
    yourVideos: 'आपके वीडियो',
    videos: 'वीडियो',
    total: 'कुल',
    emptyOwnerTitle: 'आपने अभी तक कोई वीडियो अपलोड नहीं किया है',
    emptyVisitorTitle: 'अभी कोई वीडियो अपलोड नहीं है',
    emptyOwnerDesc: 'अपने फ़ोन या कंप्यूटर से पहला वीडियो शेयर करें।',
    emptyVisitorDesc: 'इस क्रिएटर के नए वीडियो के लिए बाद में देखें।',
    uploadVideo: 'वीडियो अपलोड करें',
    statusLabel: 'स्थिति:',
    statusPublished: 'प्रकाशित',
    statusRemoved: 'हटाया गया',
    statusReview: 'समीक्षाधीन',
    manage: 'प्रबंधित करें',
    delete: 'डिलीट',
    editModalTitle: 'प्रोफ़ाइल एडिट करें',
    changePhoto: 'फ़ोटो बदलें',
    photoHint: 'JPG, PNG या WebP · अधिकतम 5 MB',
    displayNameLabel: 'प्रदर्शित नाम',
    bioLabel: 'बायो',
    bioPlaceholder: 'दर्शकों को अपने चैनल के बारे में बताएँ...',
    cancel: 'रद्द करें',
    saveChanges: 'बदलाव सेव करें',
    saving: 'सेव हो रहा है...',
    deleteConfirmTitle: (title) => `"${title}" को डिलीट करें?`,
    deleteConfirmDesc: 'इससे वीडियो फ़ाइल, लाइक्स और कमेंट्स स्थायी रूप से हट जाएँगे।',
    deleting: 'हटाया जा रहा है...',
    toastSignedOut: 'साइन आउट हो गए।',
    toastProfileUpdated: 'प्रोफ़ाइल अपडेट हो गई।',
    toastVideoDeleted: 'वीडियो डिलीट हो गया।',
    toastPhotoType: 'प्रोफ़ाइल फ़ोटो JPG, PNG या WebP होनी चाहिए।',
    toastPhotoSize: 'प्रोफ़ाइल फ़ोटो 5 MB से कम होनी चाहिए।',
  },
  auth: {
    alreadySignedIn: 'आप पहले से साइन इन हैं',
    signedInAs: (name, username) => `${name} (@${username}) के रूप में साइन इन हैं।`,
    goToProfile: 'प्रोफ़ाइल पर जाएँ',
    exploreVideos: 'वीडियो देखें',
    heroTitle: 'अपनी कहानियाँ दुनिया के साथ साझा करें',
    heroDesc:
      'सीधे अपने फ़ोन या कंप्यूटर से वीडियो अपलोड करें, अपना क्रिएटर चैनल बनाएँ और लाइक्स व कमेंट्स के ज़रिए दर्शकों से जुड़ें।',
    tabSignIn: 'साइन इन',
    tabCreateAccount: 'नया अकाउंट',
    welcomeBack: 'वापसी पर स्वागत है',
    createTitle: 'अपना अकाउंट बनाएँ',
    signInSub: 'अपने ईमेल या यूज़रनेम से साइन इन करें।',
    createSub: 'एक मिनट से भी कम समय में वीडियो अपलोड करना शुरू करें।',
    identifierLabel: 'ईमेल या यूज़रनेम',
    identifierPlaceholder: 'you@example.com या आपका यूज़रनेम',
    displayNameLabel: 'प्रदर्शित नाम',
    usernameLabel: 'यूज़रनेम',
    usernameHint: 'केवल अंग्रेज़ी अक्षर, संख्याएँ और अंडरस्कोर (_) उपयोग करें।',
    emailLabel: 'ईमेल पता',
    passwordLabel: 'पासवर्ड',
    passwordPlaceholderLogin: 'पासवर्ड दर्ज करें',
    passwordPlaceholderRegister: 'कम से कम 8 अक्षर',
    signingIn: 'साइन इन हो रहा है...',
    creatingAccount: 'अकाउंट बन रहा है...',
    toastWelcomeBack: (name) => `वापसी पर स्वागत है, ${name}।`,
    toastAccountCreated: (name) => `अकाउंट बन गया। स्वागत है, ${name}।`,
  },
  admin: {
    panelTitle: 'एडमिन पैनल',
    signInRequiredDesc:
      'मॉडरेशन टूल्स, यूज़र प्रबंधन और रिपोर्ट्स देखने के लिए पहले साइन इन करें।',
    signInBtn: 'साइन इन करें',
    claimTitle: 'पहला एडमिनिस्ट्रेटर सेट करें',
    verifyTitle: 'एडमिन एक्सेस सत्यापित करें',
    claimDesc:
      'अभी तक कोई एडमिन पासकोड सेट नहीं किया गया है। अपने अकाउंट के लिए एडमिन एक्सेस पाने हेतु कम से कम 8 अक्षरों का मज़बूत पासकोड बनाएँ।',
    verifyDesc: 'मॉडरेशन नियंत्रण खोलने के लिए सर्वर एडमिन पासकोड दर्ज करें।',
    choosePasscode: 'एडमिन पासकोड चुनें',
    enterPasscode: 'एडमिन पासकोड',
    passcodePlaceholder: 'कम से कम 8 अक्षर',
    verifying: 'सत्यापित हो रहा है...',
    claimBtn: 'एडमिन एक्सेस प्राप्त करें',
    unlockBtn: 'एडमिन पैनल खोलें',
    subtitle: 'पंजीकृत उपयोगकर्ताओं, अपलोड किए गए वीडियो और शिकायतों का प्रबंधन करें।',
    refresh: 'डेटा रिफ़्रेश करें',
    refreshing: 'रिफ़्रेश हो रहा है...',
    kpiUsers: 'पंजीकृत उपयोगकर्ता',
    kpiSuspended: (n) => `${n} निलंबित`,
    kpiPublished: 'प्रकाशित वीडियो',
    kpiRemoved: (n) => `${n} हटाए गए`,
    kpiOpenReports: 'खुली रिपोर्ट्स',
    kpiTotalReports: (n) => `कुल ${n} दर्ज`,
    kpiTotalViews: 'कुल वीडियो व्यूज़',
    kpiComments: (n) => `${n} कमेंट्स`,
    tabReports: (n) => `रिपोर्ट्स (${n})`,
    tabVideos: (n) => `वीडियो (${n})`,
    tabUsers: (n) => `उपयोगकर्ता (${n})`,
    noReportsTitle: 'समीक्षा के लिए कोई रिपोर्ट नहीं',
    noReportsDesc: 'जब दर्शक किसी वीडियो को स्पैम या अनुचित बताकर रिपोर्ट करेंगे, वह यहाँ दिखेगा।',
    statusOpen: 'खुली',
    statusResolved: 'निपटाई गई',
    statusDismissed: 'खारिज',
    creatorLabel: 'क्रिएटर:',
    reportedByLabel: 'रिपोर्टर:',
    unknown: 'अज्ञात',
    videoStatusLabel: 'वीडियो स्थिति:',
    removeVideo: 'वीडियो हटाएँ',
    resolve: 'हल करें',
    dismiss: 'खारिज करें',
    colVideo: 'वीडियो',
    colCreator: 'क्रिएटर',
    colViews: 'व्यूज़',
    colReports: 'रिपोर्ट्स',
    colStatus: 'स्थिति',
    colActions: 'कार्रवाई',
    colUser: 'उपयोगकर्ता',
    colEmail: 'ईमेल',
    colRole: 'भूमिका',
    published: 'प्रकाशित',
    removed: 'हटाया गया',
    review: 'समीक्षा',
    hide: 'छुपाएँ',
    restore: 'बहाल करें',
    you: '(आप)',
    roleUser: 'उपयोगकर्ता',
    roleCreator: 'क्रिएटर',
    roleAdmin: 'एडमिन',
    active: 'सक्रिय',
    suspended: 'निलंबित',
    suspend: 'निलंबित करें',
    reactivate: 'पुनः सक्रिय करें',
    tabStreams: (n) => `लाइव स्ट्रीम (${n})`,
    liveStatusLive: 'लाइव',
    liveStatusEnded: 'समाप्त',
    liveStatusRemoved: 'हटाया गया',
    endStream: 'स्ट्रीम बंद करें',
    removeStream: 'हटाएँ',
    noStreamsTitle: 'अभी तक कोई लाइव स्ट्रीम नहीं है',
  },
  live: {
    directoryTitle: 'लाइव स्ट्रीम्स',
    directorySubtitle: 'रीयल-टाइम लाइव प्रसारण देखें या कैमरा, स्क्रीन या वीडियो फ़ाइल से अपना लाइव शुरू करें।',
    liveNowBadge: 'लाइव',
    endedBadge: 'समाप्त',
    activeStreamsHeading: 'अभी लाइव चल रहा है',
    recentReplaysHeading: 'पिछले प्रसारण',
    noActiveTitle: 'अभी कोई लाइव नहीं है',
    noActiveDesc: 'अपने कैमरा, स्क्रीन शेयर या किसी वीडियो फ़ाइल से लाइव स्ट्रीम शुरू करें।',
    goLiveButton: 'लाइव जाएँ',
    watchReplay: 'रिकॉर्डिंग देखें',
    viewersCount: (count) => `${count.toLocaleString()} दर्शक`,
    peakViewersCount: (count) => `अधिकतम ${count.toLocaleString()} दर्शक`,
    studioTitle: 'लाइव ब्रॉडकास्ट स्टूडियो',
    studioSubtitle: 'अपने कैमरा, स्क्रीन शेयर या किसी लोकल वीडियो फ़ाइल को लाइव चैट के साथ स्ट्रीम करें।',
    signInToStreamTitle: 'लाइव जाने के लिए साइन इन करें',
    signInToStreamDesc: 'लाइव प्रसारण शुरू करने और दर्शकों से चैट करने के लिए मुफ्त अकाउंट बनाएँ या साइन इन करें।',
    sourceLabel: 'प्रसारण स्रोत (Source)',
    sourceCamera: 'कैमरा और माइक',
    sourceScreen: 'स्क्रीन शेयर',
    sourceVideoFile: 'वीडियो फ़ाइल',
    chooseBroadcastFile: 'लाइव चलाने के लिए वीडियो फ़ाइल चुनें',
    cameraPrompt: 'अपना वेबकैम और माइक देखने के लिए "कैमरा और माइक" दबाएँ।',
    screenPrompt: 'स्क्रीन या विंडो शेयर करने के लिए "स्क्रीन शेयर" दबाएँ।',
    filePrompt: 'अपने फ़ोन या कंप्यूटर से कोई भी MP4 या WebM वीडियो चुनकर लाइव चलाएँ।',
    previewReady: 'प्रिव्यू तैयार है',
    titleLabel: 'लाइव स्ट्रीम का शीर्षक',
    titlePlaceholder: 'आज आप क्या लाइव दिखा रहे हैं?',
    categoryLabel: 'श्रेणी',
    descriptionLabel: 'स्ट्रीम का विवरण',
    descriptionPlaceholder: 'दर्शकों के लिए जानकारी लिखें...',
    thumbnailLabel: 'कवर इमेज (वैकल्पिक)',
    saveRecordingLabel: 'लाइव खत्म होने के बाद रिकॉर्डिंग को वीडियो के रूप में सेव करें',
    saveRecordingHint: 'यह चालू रहने पर दर्शक बाद में भी पूरा लाइव वीडियो की तरह देख सकेंगे।',
    startLiveBtn: 'लाइव स्ट्रीम शुरू करें',
    startingLive: 'लाइव शुरू हो रहा है...',
    endLiveBtn: 'लाइव स्ट्रीम बंद करें',
    endingLive: 'बंद हो रहा है...',
    muteMic: 'माइक म्यूट करें',
    unmuteMic: 'माइक चालू करें',
    pauseCam: 'वीडियो रोकें',
    resumeCam: 'वीडियो चालू करें',
    liveChatHeading: 'लाइव चैट',
    chatPlaceholder: 'लाइव चैट में संदेश भेजें...',
    signInChatPlaceholder: 'लाइव चैट में शामिल होने के लिए साइन इन करें...',
    sendChat: 'भेजें',
    noChatYet: 'लाइव चैट में आपका स्वागत है। पहला संदेश लिखें!',
    connectingStream: 'लाइव स्ट्रीम से जुड़ रहा है...',
    bufferingStream: 'ब्रॉडकास्टर से लाइव वीडियो आ रहा है...',
    streamEndedTitle: 'यह लाइव प्रसारण समाप्त हो गया है',
    streamEndedDesc: 'देखने के लिए धन्यवाद।',
    streamUnavailableTitle: 'लाइव स्ट्रीम उपलब्ध नहीं है',
    streamUnavailableDesc: 'यह स्ट्रीम नहीं मिली या हटा दी गई है।',
    tapToUnmute: 'आवाज़ सुनने के लिए टैप करें',
    shareStreamTitle: 'लाइव स्ट्रीम शेयर करें',
    shareStreamSubtitle: 'दर्शकों को लाइव जोड़ने के लिए यह लिंक कॉपी करें।',
    toastLiveStarted: 'अब आप लाइव हैं!',
    toastLiveEnded: 'लाइव स्ट्रीम समाप्त हो गई।',
    toastReplaySaved: 'लाइव रिकॉर्डिंग वीडियो के रूप में सेव हो गई!',
    toastMediaError: 'कैमरा/माइक एक्सेस नहीं हो सका। अनुमति दें या स्क्रीन शेयर / वीडियो फ़ाइल चुनें।',
  },
  pwa: {
    installButton: 'ऐप इंस्टॉल करें',
    guideTitle: 'सभी डिवाइस पर DostBook इंस्टॉल करें',
    guideSubtitle: 'यह Android, iPhone/iPad, लैपटॉप और PC सभी पर ऐप की तरह चलता है।',
    androidTitle: 'Android (Chrome / Edge)',
    androidSteps: 'ब्राउज़र के ऊपर दाएँ मेनू (⋮) पर टैप करें और "Install app" या "Add to Home screen" चुनें।',
    iosTitle: 'iPhone / iPad (Safari)',
    iosSteps: 'Safari में नीचे Share बटन दबाएँ, फिर स्क्रॉल करके "Add to Home Screen" चुनें।',
    desktopTitle: 'लैपटॉप और PC (Chrome / Edge)',
    desktopSteps: 'एड्रेस बार के दाईं ओर Install आइकन पर क्लिक करें, या मेनू → "Install DostBook" चुनें।',
    close: 'ठीक है',
    offlineBanner: 'ऑफ़लाइन मोड — कैश्ड ऐप इंटरफ़ेस चल रहा है',
  },
};

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: Translations;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem('mvp_lang');
      if (saved === 'en' || saved === 'hi') return saved;
    } catch {
      // Ignore storage access errors
    }
    return 'en';
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem('mvp_lang', lang);
    } catch {
      // Ignore storage access errors
    }
  }, [lang]);

  const toggleLang = () => setLangState((prev) => (prev === 'en' ? 'hi' : 'en'));
  const t = lang === 'hi' ? HI : EN;

  return (
    <LanguageContext.Provider value={{ lang, setLang: setLangState, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
