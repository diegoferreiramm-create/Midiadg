importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging-compat.js');

const firebaseConfig = {
    apiKey: "AIzaSyC1QQRli6O-VUOvVbfcTZLkKqppX7EU6tI",
    authDomain: "meu-mini-sistema-push.firebaseapp.com",
    projectId: "meu-mini-sistema-push",
    storageBucket: "meu-mini-sistema-push.firebasestorage.app",
    messagingSenderId: "823838883672",
    appId: "1:823838883672:web:9f9db81040e4960c6eef2d"
};

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
    console.log('[firebase-messaging-sw.js] Mensagem recebida: ', payload);
    const notificationTitle = (payload.notification && payload.notification.title) || 'Atualização na sua Carteira!';
    const notificationOptions = {
        body: (payload.notification && payload.notification.body) || 'Há uma nova atualização no seu cadastro.',
        icon: 'https://www.midiadg.com.br/imag/logo_asesc.jpeg'
    };
    return self.registration.showNotification(notificationTitle, notificationOptions);
});
