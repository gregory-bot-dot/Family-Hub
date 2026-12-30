
/* ==========================================
   FAMILY HUB
   Firebase Authentication + Realtime Database
   Sauvegarde locale + synchronisation cloud
========================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "familyHub_v1";

  
  const defaultData = {
  tasks: [],
    routines: {},
    schoolLessons: {},
    schoolHomework: {},
  events: [],
  shopping: [],
  shoppingNote: "",
  expenses: [],
  houseEquipment: [],
  houseMaintenance: [],
  familyNotes: [],
  vehicles: [],
  vehicleMaintenance: [],
  childMissions: [],
  childGoals: [],
  dogProfile: {
    name: "Vaïko",
    breed: "Berger Américain Miniature",
    sex: "Mâle",
    birthDate: "",
    weight: "",
    vet: "",
    vetPhone: "",
    food: "",
    notes: ""
  }
};


  const firebaseConfig = {
    apiKey: "AIzaSyD-lfTL1pI4rTr7Pa3CbKUTZHhEsmtW9A8",
    authDomain: "family-hub-d95d1.firebaseapp.com",
    databaseURL: "https://family-hub-d95d1-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "family-hub-d95d1",
    storageBucket: "family-hub-d95d1.firebasestorage.app",
    messagingSenderId: "1022044227592",
    appId: "1:1022044227592:web:88f2adc9b8476c96bf29bd"
  };

  const ADMIN_UID = "MBoDlwZF2SM236mDdPxJuA5zl4z1";
  const VAPID_PUBLIC_KEY =
  "BEZ2Apz296TuYVJYwQ3Z_D8HnivG_GXLiFYZYchR2yiKH6z6w3zdbvJwtJ3vExVw8qPzqHweirf-Q8di0dIs36Y";
  let localDataAvailable = false;
  let data = loadData();
  let auth = null;
  let database = null;
  let userRef = null;
  let syncReady = false;
  let syncIssue = "";
  let syncWaitTimer = null;
  let syncGeneration = 0;
  let currentUser = null;
  let saveTimer = null;

  
  function cloneDefault() {
  return {
    tasks: [],
    routines: {},
    events: [],
    shopping: [],
    shoppingNote: "",
    expenses: [],
    houseEquipment: [],
    houseMaintenance: [],
    familyNotes: [],
    vehicles: [],
    vehicleMaintenance: [],
    childMissions: [],
    childGoals: [],
    dogProfile: {
      name: "Vaïko",
      breed: "Berger Américain Miniature",
      sex: "Mâle",
      birthDate: "",
      weight: "",
      vet: "",
      vetPhone: "",
      food: "",
      notes: ""
    }
  };
}


  function validFamilyAvatars(value) {
    const result = {};
    if (!value || typeof value !== "object" || Array.isArray(value)) return result;
    ["gregory","marion","emma","jade","vaiko"].forEach(key => {
      const url = value[key];
      if (typeof url === "string" && url.length <= 90000 &&
          /^data:image\/jpeg;base64,\/[a-zA-Z0-9+/]+={0,2}$/.test(url)) result[key] = url;
    });
    return result;
  }

function normalizeData(value) {
  const result = value && typeof value === "object"
    ? value
    : cloneDefault();

  const defaults = cloneDefault();

  return {
    ...defaults,
    ...result,
    tasks: Array.isArray(result.tasks) ? result.tasks : [],
    routines: result.routines && typeof result.routines === "object" && !Array.isArray(result.routines) ? result.routines : {},
    schoolLessons: result.schoolLessons && typeof result.schoolLessons === 'object' && !Array.isArray(result.schoolLessons) ? result.schoolLessons : {},
    schoolHomework: result.schoolHomework && typeof result.schoolHomework === 'object' && !Array.isArray(result.schoolHomework) ? result.schoolHomework : {},
    events: Array.isArray(result.events) ? result.events : [],
    shopping: Array.isArray(result.shopping) ? result.shopping : [],
    shoppingNote: typeof result.shoppingNote === "string"
      ? result.shoppingNote
      : "",
    expenses: Array.isArray(result.expenses) ? result.expenses : [],
    houseEquipment: Array.isArray(result.houseEquipment) ? result.houseEquipment : [],
    houseMaintenance: Array.isArray(result.houseMaintenance) ? result.houseMaintenance : [],
    familyNotes: Array.isArray(result.familyNotes) ? result.familyNotes : [],
    vehicles: Array.isArray(result.vehicles) ? result.vehicles : [],
    vehicleMaintenance: Array.isArray(result.vehicleMaintenance) ? result.vehicleMaintenance : [],
    childMissions: Array.isArray(result.childMissions) ? result.childMissions : [],
    childGoals: Array.isArray(result.childGoals) ? result.childGoals : [],
    familyAvatars: validFamilyAvatars(result.familyAvatars),
    dogProfile: {
      ...defaults.dogProfile,
      ...(result.dogProfile && typeof result.dogProfile === "object"
        ? result.dogProfile
        : {})
    }
  };
}


  function loadData() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      localDataAvailable = !!(saved && typeof saved === "object" && !Array.isArray(saved));
      return normalizeData(saved);
    } catch (error) {
      return cloneDefault();
    }
  }

  function localSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      localDataAvailable = true;
    } catch (error) {
      console.error("Erreur de sauvegarde locale :", error);
    }
  }

  function setAuthMessage(message, type = "") {
    const element = document.getElementById("authMessage");
    if (!element) return;

    element.textContent = message;
    element.className = "auth-message" + (type ? " " + type : "");
  }

  function setLoginLoading(loading) {
    const button = document.getElementById("loginButton");
    if (!button) return;

    button.disabled = loading;
    button.textContent = loading ? "Connexion..." : "Se connecter";
  }

  function showApplication() {
    document.body.classList.add("authenticated");
  }

  function hideApplication() {
    document.body.classList.remove("authenticated");
  }

  function initializeFirebase() {
    if (!window.firebase) {
      setAuthMessage(
        "Impossible de charger Firebase. Vérifiez votre connexion internet.",
        "error"
      );
      return false;
    }

    try {
      if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }

      auth = firebase.auth();
      database = firebase.database();

      return true;
    } catch (error) {
      console.error(error);
      setAuthMessage(
        "Erreur lors de l'initialisation de Firebase.",
        "error"
      );
      return false;
    }
  }

  // ==========================================
  // AUTHENTIFICATION
  // ==========================================

  function initializeAuthentication() {
    const loginForm = document.getElementById("loginForm");

    if (!loginForm) {
      console.error("Formulaire de connexion introuvable.");
      return;
    }

    if (!initializeFirebase()) return;

    // Empêche Safari de recharger la page à l'envoi du formulaire.
    loginForm.addEventListener("submit", async event => {
      event.preventDefault();

      const email = document.getElementById("loginEmail").value.trim();
      const password = document.getElementById("loginPassword").value;

      if (!email || !password) {
        setAuthMessage("Veuillez remplir les deux champs.", "error");
        return;
      }

      setLoginLoading(true);
      setAuthMessage("Vérification de vos identifiants...");

      try {
        await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
        await auth.signInWithEmailAndPassword(email, password);
      } catch (error) {
        console.error("Erreur de connexion Firebase :", error);
        setAuthMessage(getAuthError(error), "error");
        setLoginLoading(false);
      }
    });

    const resetPasswordButton = document.getElementById("resetPassword");

    if (resetPasswordButton) {
      resetPasswordButton.addEventListener("click", async () => {
        const email = document.getElementById("loginEmail").value.trim();

        if (!email) {
          setAuthMessage(
            "Saisissez d'abord votre adresse e-mail.",
            "error"
          );
          return;
        }

        try {
          await auth.sendPasswordResetEmail(email);
          setAuthMessage(
            "Un e-mail de réinitialisation vient de vous être envoyé.",
            "success"
          );
        } catch (error) {
          setAuthMessage(getAuthError(error), "error");
        }
      });
    }

    const googleButton = document.getElementById("googleLogin");
    const linkButton = document.getElementById("linkGoogle");
    const googleProvider = () => {
      const provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({prompt: "select_account"});
      return provider;
    };
    googleButton.addEventListener("click", async () => {
      googleButton.disabled = true;
      try {
        await auth.signInWithPopup(googleProvider());
      } catch (error) {
        setAuthMessage(error.code === "auth/account-exists-with-different-credential"
          ? "Connectez-vous une dernière fois avec votre mot de passe, puis associez Google."
          : getAuthError(error), "error");
      } finally { googleButton.disabled = false; }
    });
    linkButton.addEventListener("click", async () => {
      const user = auth.currentUser;
      if (!user || user.uid !== ADMIN_UID) return;
      linkButton.disabled = true;
      const status = document.getElementById("googleLinkStatus");
      try {
        await user.linkWithPopup(googleProvider());
        status.textContent = "Compte Google associé. Vous pouvez désormais vous connecter avec Google.";
        linkButton.hidden = true;
      } catch (error) {
        status.textContent = getAuthError(error);
      } finally { linkButton.disabled = false; }
    });

    const logoutButton = document.getElementById("logoutButton");

    if (logoutButton) {
      logoutButton.addEventListener("click", async () => {
        try {
          if (saveTimer && syncReady && userRef && currentUser) {
            clearTimeout(saveTimer);
            saveTimer = null;
            await userRef.set(data);
          }
          if ("serviceWorker" in navigator && currentUser) {
            const registration = await navigator.serviceWorker.getRegistration();
            const subscription = registration && registration.pushManager ? await registration.pushManager.getSubscription() : null;
            if (subscription) {
              const token = await currentUser.getIdToken();
              const response = await fetch("https://family-hub-api.pasquet-gregory.workers.dev/push/unsubscribe", {
                method:"POST", headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},
                body:JSON.stringify({endpoint:subscription.endpoint})
              });
              if (!response.ok) throw new Error("Révocation des notifications impossible");
              await subscription.unsubscribe();
            }
          }
          await auth.signOut();
          localStorage.removeItem(STORAGE_KEY);
          localDataAvailable = false;
          data = cloneDefault();
          const pushButton = document.getElementById("enablePushNotifications");
          const pushStatus = document.getElementById("pushNotificationsStatus");
          if (pushButton) pushButton.textContent = "Activer les notifications";
          if (pushStatus) pushStatus.textContent = "Notifications désactivées sur cet appareil.";
          renderAll();
        } catch (error) {
          setAuthMessage("Déconnexion ou sauvegarde impossible. Réessayez.", "error");
          console.error(error);
        }
      });
    }

    auth.onAuthStateChanged(async user => {
      currentUser = user;
      setLoginLoading(false);

      if (!user) {
        clearTimeout(saveTimer);
        clearTimeout(syncWaitTimer);
        syncGeneration++;
        syncIssue = "";
        if (userRef) userRef.off("value");
        userRef = null;
        syncReady = false;
        hideApplication();
        setFamilyScreen(false, false);
        setAuthMessage("Connectez-vous pour accéder à votre espace.");
        return;
      }

      if (user.uid !== ADMIN_UID) {
        await auth.signOut();
        hideApplication();
        setAuthMessage(
          "Ce compte n'est pas autorisé à accéder à FAMILY HUB.",
          "error"
        );
        return;
      }

      setAuthMessage("Connexion réussie.", "success");
      showApplication();
      restoreFamilyScreen();
      linkButton.hidden = user.providerData.some(p => p.providerId === "google.com");

      await startCloudSync(user);
    });
  }

  function getAuthError(error) {
    const messages = {
      "auth/invalid-email": "L'adresse e-mail n'est pas valide.",
      "auth/user-not-found": "Aucun compte ne correspond à cette adresse.",
      "auth/wrong-password": "Le mot de passe est incorrect.",
      "auth/invalid-credential": "Adresse e-mail ou mot de passe incorrect.",
      "auth/too-many-requests": "Trop de tentatives. Réessayez plus tard.",
      "auth/network-request-failed": "Problème de connexion internet.",
      "auth/email-not-found": "Aucun compte ne correspond à cette adresse.",
      "auth/operation-not-allowed": "La connexion par e-mail n'est pas activée.",
      "auth/web-storage-unsupported": "Safari ne permet pas de conserver la session. Vérifiez ses réglages de confidentialité."
    };

    return messages[error.code] ||
      "Une erreur est survenue : " + error.message;
  }

  // ==========================================
  // SYNCHRONISATION CLOUD
  // ==========================================

  async function startCloudSync(user) {
    if (!database || !user || user.uid !== ADMIN_UID) return;
    const generation = ++syncGeneration;
    const active = () => generation === syncGeneration && currentUser && currentUser.uid === user.uid;
    clearTimeout(syncWaitTimer);
    if (userRef) userRef.off("value");
    syncReady = false;
    syncIssue = "";
    const ref = database.ref("familyHub/" + user.uid + "/data");
    userRef = ref;
    renderFamilyScreen();
    syncWaitTimer = setTimeout(() => {
      if (!active() || syncReady) return;
      syncIssue = "Le cloud ne répond pas. Réessayez.";
      renderFamilyScreen();
    }, 12000);

    try {
      const snapshot = await ref.once("value");
      if (!active()) return;

      if (snapshot.exists()) {
        data = normalizeData(snapshot.val());
        localSave();
      } else {
        await ref.set(data);
      }
      if (!active()) return;

      // L'état de connexion ne dépend plus du rendu d'une autre rubrique.
      clearTimeout(syncWaitTimer);
      syncReady = true;
      syncIssue = "";
      ref.on("value", snapshot => {
        if (!active() || !snapshot.exists()) return;
        data = normalizeData(snapshot.val());
        localSave();
        renderAll();
      }, error => {
        if (!active()) return;
        console.error("Erreur de synchronisation :", error);
        syncReady = false;
        syncIssue = "Synchronisation interrompue. Réessayez.";
        renderFamilyScreen();
        setAuthMessage(syncIssue, "error");
      });

      renderAll();
      setAuthMessage("Vos données sont synchronisées avec le cloud.", "success");
    } catch (error) {
      if (!active()) return;
      clearTimeout(syncWaitTimer);
      console.error("Erreur Firebase :", error);
      syncReady = false;
      syncIssue = "Impossible de charger les données du cloud. Réessayez.";
      renderFamilyScreen();
      setAuthMessage(syncIssue, "error");
    }
  }

  function save() {
    localSave();
    renderAll();

    if (!syncReady || !userRef || !currentUser) return;

    clearTimeout(saveTimer);

    saveTimer = setTimeout(async () => {
      saveTimer = null;
      try {
        await userRef.set(data);

// Mise à jour du récapitulatif destiné aux notifications
try {
  const token = await currentUser.getIdToken();

  await fetch(
    "https://family-hub-api.pasquet-gregory.workers.dev/push/snapshot",
    {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + token
      }
    }
  );
} catch (pushError) {
  console.error("Mise à jour du récapitulatif impossible :", pushError);
}
      } catch (error) {
        console.error("Erreur d'enregistrement cloud :", error);
        setAuthMessage(
          "La sauvegarde cloud a échoué. Vérifiez votre connexion.",
          "error"
        );
      }
    }, 250);
  }

  // ==========================================
  // SAUVEGARDE ET RESTAURATION FAMILIALE
  // ==========================================

  const exportBackupButton = document.getElementById("exportBackup");
  const importBackupButton = document.getElementById("importBackupButton");
  const importBackupFile = document.getElementById("importBackupFile");
  const backupMessage = document.getElementById("backupMessage");

  function setBackupMessage(message, type = "") {
    if (!backupMessage) return;

    backupMessage.textContent = message;
    backupMessage.className = "notice" + (type ? " " + type : "");
  }

  function requestBackupPassword(message) {
    return new Promise(resolve => {
      const dialog = document.createElement("dialog");
      const form = document.createElement("form");
      form.method = "dialog";
      const label = document.createElement("label");
      label.textContent = message;
      const field = document.createElement("input");
      field.type = "password";
      field.autocomplete = "off";
      field.required = true;
      label.appendChild(field);
      const ok = document.createElement("button");
      ok.type = "submit";
      ok.textContent = "Valider";
      ok.value = "ok";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.textContent = "Annuler";
      cancel.addEventListener("click", () => dialog.close("cancel"));
      form.append(label, ok, cancel);
      dialog.append(form);
      document.body.append(dialog);
      dialog.addEventListener("close", () => {
        const result = dialog.returnValue === "ok" ? field.value : null;
        field.value = "";
        dialog.remove();
        resolve(result);
      }, {once:true});
      dialog.showModal();
      field.focus();
    });
  }

  const backupEncode = bytes => btoa(Array.from(new Uint8Array(bytes), b => String.fromCharCode(b)).join(""));
  const backupDecode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  async function backupKey(password, salt) {
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({name:"PBKDF2", salt, iterations:600000, hash:"SHA-256"}, material, {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
  }
  async function encryptBackup(backup, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await backupKey(password, salt);
    const ciphertext = await crypto.subtle.encrypt({name:"AES-GCM",iv}, key, new TextEncoder().encode(JSON.stringify(backup)));
    return {format:"family-hub-encrypted-backup",version:1,salt:backupEncode(salt),iv:backupEncode(iv),ciphertext:backupEncode(ciphertext)};
  }
  async function decryptBackup(backup, password) {
    if (backup.version !== 1) throw new Error("Version chiffrée inconnue");
    const salt = backupDecode(backup.salt), iv = backupDecode(backup.iv);
    if (salt.length !== 16 || iv.length !== 12) throw new Error("Sauvegarde chiffrée invalide");
    const key = await backupKey(password,salt);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv},key,backupDecode(backup.ciphertext))));
  }

  if (exportBackupButton) {
    exportBackupButton.addEventListener("click", async () => {
      try {
        const backup = {
          format: "family-hub-backup",
          version: 1,
          createdAt: new Date().toISOString(),
          data: normalizeData(data)
        };

        const password = await requestBackupPassword("Mot de passe de sauvegarde (12 caractères minimum)");
        if (password === null) return;
        if (password.length < 12) { setBackupMessage("Mot de passe trop court.", "error"); return; }
        if (await requestBackupPassword("Confirmez le mot de passe de sauvegarde.") !== password) { setBackupMessage("Mots de passe différents.", "error"); return; }
        const encrypted = await encryptBackup(backup, password);
        const blob = new Blob(
          [JSON.stringify(encrypted, null, 2)],
          { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const date = new Date().toISOString().slice(0, 10);

        link.href = url;
        link.download = `family-hub-sauvegarde-${date}.json`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        setBackupMessage(
          "Sauvegarde téléchargée avec succès.",
          "success"
        );
      } catch (error) {
        console.error("Erreur export :", error);
        setBackupMessage(
          "Impossible de créer la sauvegarde.",
          "error"
        );
      }
    });
  }

  if (importBackupButton && importBackupFile) {
    importBackupButton.addEventListener("click", () => {
      importBackupFile.click();
    });

    importBackupFile.addEventListener("change", async () => {
      const file = importBackupFile.files && importBackupFile.files[0];

      if (!file) return;

      try {
        if (file.size > 10 * 1024 * 1024) throw new Error("Sauvegarde trop volumineuse.");
        const content = await file.text();
        let backup = JSON.parse(content);
        if (backup && backup.format === "family-hub-encrypted-backup") {
          const password = await requestBackupPassword("Mot de passe de la sauvegarde");
          if (password === null) return;
          backup = await decryptBackup(backup, password);
        }
        if (!backup || backup.version !== 1 || !backup.data || typeof backup.data !== "object" || Array.isArray(backup.data)) {
          throw new Error("Version de sauvegarde non prise en charge.");
        }
        for (const [key, value] of Object.entries(cloneDefault())) {
          if (Array.isArray(value) && key in backup.data &&
              (!Array.isArray(backup.data[key]) || backup.data[key].some(item => !item || typeof item !== "object" || Array.isArray(item)))) {
            throw new Error("Collection invalide : " + key);
          }
        }

        if (
          backup.format !== "family-hub-backup" ||
          !backup.data ||
          !Array.isArray(backup.data.tasks) ||
          !Array.isArray(backup.data.events) ||
          !Array.isArray(backup.data.shopping) ||
          !Array.isArray(backup.data.expenses)
        ) {
          throw new Error("Format de sauvegarde invalide.");
        }

        const confirmed = window.confirm(
          "Attention : cette restauration va remplacer les données actuelles " +
          "par celles du fichier sélectionné. " +
          "Télécharge une sauvegarde actuelle avant de continuer. " +
          "Souhaites-tu vraiment poursuivre ?"
        );

        if (!confirmed) {
          setBackupMessage("Restauration annulée.");
          return;
        }

        data = normalizeData(backup.data);
        save();

        setBackupMessage(
          "Sauvegarde restaurée. Les données sont enregistrées.",
          "success"
        );

      } catch (error) {
        console.error("Erreur restauration :", error);

        setBackupMessage(
          "Fichier invalide ou impossible à lire. Aucune donnée restaurée.",
          "error"
        );
      } finally {
        importBackupFile.value = "";
      }
    });
  }

  // ==========================================
  // OUTILS
  // ==========================================

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    }[char]));
  }

  function formatDate(dateString, options = {
    day: "numeric",
    month: "short",
    year: "numeric"
  }) {
    if (!dateString) return "";

    const date = new Date(dateString + "T12:00:00");

    return new Intl.DateTimeFormat("fr-FR", options).format(date);
  }

  function makeId() {
    return Date.now() + "-" + Math.random().toString(16).slice(2);
  }

  function localDateISO(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return year + "-" + month + "-" + day;
  }

  // ==========================================
  // DATES ET EN-TÊTES
  // ==========================================

  const today = new Date();

  const todayText = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(today);

  document.getElementById("todayLabel").textContent = todayText;
  document.getElementById("welcomeDate").textContent = todayText;

  document.getElementById("overviewDate").textContent =
    new Intl.DateTimeFormat("fr-FR", {
      month: "long",
      year: "numeric"
    }).format(today);

  // ==========================================
  // NAVIGATION
  // ==========================================

    const pageLabels = {
    home: "Accueil",
    calendar: "Calendrier",
    tasks: "Tâches",
    shopping: "Courses",
    house: "Maison",
    notes: "Bloc-notes familial",
    vehicles: "Véhicules",
    children: "Espace enfants",
    budget: "Budget",
    documents: "Documents",
    family: "Famille & Vaïko",
    assistant: "Assistant familial"
  };

  
  function showPage(name) {
    if (!pageLabels[name]) return;

    document.querySelectorAll(".page").forEach(page => {
      page.classList.toggle("active", page.id === "page-" + name);
    });

    document.querySelectorAll(".nav-link").forEach(button => {
      button.classList.toggle("active", button.dataset.page === name);
    });

    document.querySelectorAll(".mobile-nav-item").forEach(button => {
      button.classList.toggle("active", button.dataset.page === name);
    });

    const moreButton = document.getElementById("mobileMoreButton");
    if (moreButton) {
      moreButton.classList.toggle(
        "active",
["shopping", "house", "notes", "vehicles", "children", "budget", "documents", "family", "assistant"].includes(name)
      );
    }

    document.getElementById("pageName").textContent = pageLabels[name];

    closeMenu();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }


  document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", event => {
      event.preventDefault();
      showPage(button.dataset.page);
    });
  });

  document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => showPage(button.dataset.go));
  });

  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("mobileOverlay");

  function closeMenu() {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
  }

  document.getElementById("menuToggle").addEventListener("click", () => {
    sidebar.classList.toggle("open");
    overlay.classList.toggle("show");
  });

  overlay.addEventListener("click", closeMenu);
  const mobileMoreButton = document.getElementById("mobileMoreButton");
  const mobileMoreMenu = document.getElementById("mobileMoreMenu");

  if (mobileMoreButton && mobileMoreMenu) {
    mobileMoreButton.addEventListener("click", () => {
      mobileMoreMenu.classList.toggle("show");
    });

    mobileMoreMenu.querySelectorAll("[data-page]").forEach(button => {
      button.addEventListener("click", () => {
        showPage(button.dataset.page);
      });
    });
  }
  // ==========================================
  // TÂCHES
  // ==========================================


  // Routines : un modèle par habitude, un état par date. Aucune occurrence dupliquée.
  let routineBusy = false;
  const routineLabels = {daily:"Tous les jours",weekdays:"Lundi à vendredi",weekly:"Chaque semaine",biweekly:"Toutes les deux semaines",monthly:"Chaque mois"};

  function routineDateValid(date) {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const value = new Date(date + "T12:00:00");
    return Number.isFinite(value.getTime()) && localDateISO(value) === date;
  }

  function routineOccursOn(item, dateISO) {
    if (!item || item.paused || !routineDateValid(item.startDate) || !routineDateValid(dateISO) || dateISO < item.startDate) return false;
    const diff = getDayDifference(item.startDate,dateISO);
    const day = new Date(dateISO+"T12:00:00");
    if (item.frequency === "daily") return true;
    if (item.frequency === "weekdays") return day.getDay() >= 1 && day.getDay() <= 5;
    if (item.frequency === "weekly") return diff % 7 === 0;
    if (item.frequency === "biweekly") return diff % 14 === 0;
    if (item.frequency === "monthly") {
      const start = new Date(item.startDate+"T12:00:00");
      const last = new Date(day.getFullYear(),day.getMonth()+1,0,12).getDate();
      return day.getDate() === Math.min(start.getDate(),last);
    }
    return false;
  }

  function routineCompleted(item,dateISO) {
    return !!(item.completed && item.completed[dateISO] === true);
  }

  function routineItems() {
    const source = data.routines;
    if (!source || typeof source !== "object" || Array.isArray(source)) return [];
    return Object.keys(source).filter(key => /^[A-Za-z0-9_-]+$/.test(key) && source[key] && typeof source[key] === "object")
      .map(key => Object.assign({},source[key],{id:key}));
  }

  function routineOccurrences(dateISO) {
    return routineItems().filter(item => routineOccursOn(item,dateISO)).map(item => ({
      id:item.id, title:item.title,person:item.person || "Famille",priority:item.priority || "normal",
      date:dateISO,done:routineCompleted(item,dateISO),routine:true,frequency:item.frequency,createdAt:item.createdAt||0
    }));
  }

  function pendingWithRoutines(dateISO) {
    return data.tasks.filter(item => item && !item.done).concat(routineOccurrences(dateISO).filter(item => !item.done),schoolItems('schoolHomework').filter(item => !item.done).map(item => Object.assign({},item,{schoolHomework:true,priority:'normal'})));
  }

  function routineNext(item, today) {
    if (item.paused || !routineDateValid(item.startDate)) return "";
    const start = today > item.startDate ? today : item.startDate;
    const d = new Date(start+"T12:00:00");
    for (let n=0;n<370;n++) {
      const iso = localDateISO(d);
      if (routineOccursOn(item,iso) && !routineCompleted(item,iso)) return iso;
      d.setDate(d.getDate()+1);
    }
    return "";
  }

  function routineButtonsDisabled() {
    return routineBusy || fsBusy || !syncReady || !currentUser || currentUser.uid !== ADMIN_UID || !userRef;
  }

  function routineStatus(message) {
    const status = document.getElementById("routineFormStatus");
    if (status) status.textContent = message;
    if (fsActive && fs("fsFeedback")) fs("fsFeedback").textContent = message;
  }

  async function routineChange(id, change, success, collection = 'routines') {
    if (['routines','schoolLessons','schoolHomework'].indexOf(collection) === -1) return false;
    const status = collection === 'routines' ? routineStatus : schoolStatus;
    if (!/^[A-Za-z0-9_-]+$/.test(id) || routineButtonsDisabled()) {
      status("Attendez la synchronisation avant de modifier cet élément.");
      return false;
    }
    routineBusy = true;
    const ref = userRef, uid = currentUser.uid;
    status("Enregistrement…");
    renderRoutineList();
    renderSchool();
    renderFamilyScreen();
    try {
      // Si une tâche ordinaire attend sa sauvegarde, terminer cette écriture d'abord.
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
        await ref.set(data);
      }
      if (!currentUser || currentUser.uid !== uid || userRef !== ref) throw new Error("Session interrompue.");
      const result = await ref.child(collection).child(id).transaction(current => change(current),undefined,false);
      if (!result.committed) throw new Error("Action non confirmée.");
      if (!currentUser || currentUser.uid !== uid || userRef !== ref) return false;
      const updated = result.snapshot.val();
      if (!data[collection] || typeof data[collection] !== "object" || Array.isArray(data[collection])) data[collection] = {};
      if (updated) data[collection][id] = updated; else delete data[collection][id];
      localSave();
      status(success);
      return true;
    } catch (error) {
      console.error("Routines :",error);
      status("Enregistrement impossible. Réessayez après synchronisation.");
      return false;
    } finally {
      routineBusy = false;
      renderAll();
    }
  }

  function addRoutine(title,person,date,priority,frequency) {
    if (!Object.prototype.hasOwnProperty.call(routineLabels,frequency)) return Promise.resolve(false);
    const startDate = date || localDateISO(new Date());
    if (!routineDateValid(startDate)) { routineStatus("Choisissez une date de début valide."); return Promise.resolve(false); }
    const id = makeId();
    const item = {title:title,person:person,startDate:startDate,priority:priority,frequency:frequency,createdAt:Date.now(),paused:false};
    return routineChange(id,current => current === null ? item : undefined,"Routine ajoutée.");
  }

  function routineToggleMarkup(item,compact) {
    const disabled = routineButtonsDisabled() ? " disabled" : "";
    const klass = compact ? "fs-check" : "check-button";
    return '<button type="button" class="' + klass + (item.done ? ' checked' : '') + '" data-routine-action="toggle" data-routine-id="' +
      escapeHTML(item.id) + '" data-routine-date="' + escapeHTML(item.date) + '" data-routine-complete="' + (item.done ? "0":"1") +
      '" aria-pressed="' + (item.done ? "true":"false") + '" aria-label="' + escapeHTML((item.done ? "Rétablir ":"Terminer ")+(item.title||"")) +
      '"' + disabled + '>' + (item.done ? "✓":"") + '</button>';
  }

  function renderRoutineList() {
    const list = document.getElementById("routineList");
    if (!list) return;
    if (!currentUser || currentUser.uid !== ADMIN_UID) { list.innerHTML = '<p class="empty-state">Connectez-vous.</p>'; return; }
    const today = localDateISO(new Date());
    const items = routineItems().sort((a,b) => Number(!!a.paused)-Number(!!b.paused) || String(a.title||"").localeCompare(String(b.title||"")));
    list.innerHTML = items.length ? items.map(item => {
      const due = routineOccursOn(item,today), done = due && routineCompleted(item,today);
      const next = routineNext(item,today);
      const when = item.paused ? "Suspendue" : due && !done ? "Aujourd’hui" : due && done ? "Terminée aujourd’hui" :
        next ? "Prochaine : " + fsSafeDate(next) : "Pas de prochaine occurrence";
      return '<div class="item-row routine-row' + (done ? ' done' : '') + '">' +
        (due ? routineToggleMarkup(Object.assign({},item,{date:today,done:done}),false) : '<span class="routine-symbol" aria-hidden="true">↻</span>') +
        '<div class="item-main"><strong>' + escapeHTML(item.title||"") + '</strong><small>' +
        escapeHTML([item.person||"Famille",routineLabels[item.frequency]||"Routine",when].join(" · ")) + '</small></div>' +
        fsAvatarMarkup(item.person,true) +
        '<button type="button" class="routine-pause" data-routine-action="pause" data-routine-id="' + escapeHTML(item.id) +
        '" data-routine-pause="' + (item.paused ? "0":"1") + '"' + (routineButtonsDisabled() ? " disabled":"") + '>' +
        (item.paused ? "Reprendre":"Suspendre") + '</button></div>';
    }).join("") : '<p class="empty-state">Aucune routine. Choisissez une fréquence lors de l’ajout d’une tâche.</p>';
  }


  // ÉCOLE : données distinctes, synchronisation par enregistrement.
  const schoolDays = ["Dimanche","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"];
  function schoolItems(collection) {
    const map = data[collection] || {};
    return Object.keys(map).filter(id => /^[A-Za-z0-9_-]+$/.test(id) && map[id] && ["Emma","Jade"].indexOf(map[id].person) !== -1)
      .map(id => Object.assign({},map[id],{id:id}));
  }
  function schoolOccurs(item,date) {
    return !!(item && !item.paused && routineDateValid(date) &&
      (!item.startDate || date >= item.startDate) && (!item.endDate || date <= item.endDate) &&
      Number(item.weekday) === new Date(date+"T12:00:00").getDay());
  }
  function schoolStatus(message) {
    ["schoolStatus","schoolTaskStatus"].forEach(id => { const el=fs(id); if(el) el.textContent=message; });
    if(fsActive && fs("fsFeedback")) fs("fsFeedback").textContent=message;
  }
  function schoolToggle(item,compact) {
    return '<button type="button" class="'+(compact?'fs-check':'check-button')+(item.done?' checked':'')+
      '" data-school-action="homework" data-school-id="'+escapeHTML(item.id)+'" data-school-value="'+(item.done?'0':'1')+
      '" aria-pressed="'+(item.done?'true':'false')+'" aria-label="'+escapeHTML((item.done?'Rétablir ':'Terminer ')+item.title)+'"'+
      (routineButtonsDisabled()?' disabled':'')+'>'+(item.done?'✓':'')+'</button>';
  }
  function schoolHomeworkRows(items) {
    return items.length ? items.map(item => '<div class="item-row'+(item.done?' done':'')+'">'+schoolToggle(item,false)+
      '<div class="item-main"><strong>'+escapeHTML(item.title)+'</strong><small>'+escapeHTML(item.person+' · '+fsSafeDate(item.date)+(item.date<localDateISO(new Date())&&!item.done?' · En retard':''))+'</small></div>'+
      fsAvatarMarkup(item.person,true)+'</div>').join("") : '<p class="empty-state">Aucun devoir enregistré.</p>';
  }
  function renderSchool() {
    const lessons=fs("schoolLessonList"), homework=fs("schoolHomeworkList"), tasks=fs("schoolHomeworkTaskList");
    if(!lessons && !homework && !tasks) return;
    if(!currentUser || currentUser.uid!==ADMIN_UID) {
      [lessons,homework,tasks].forEach(el => {if(el) el.innerHTML='<p class="empty-state">Connectez-vous.</p>';}); return;
    }
    const disabled=routineButtonsDisabled()?' disabled':'';
    const all=schoolItems("schoolLessons").filter(childMatches).sort((a,b)=>a.person.localeCompare(b.person)||((Number(a.weekday)+6)%7)-((Number(b.weekday)+6)%7)||String(a.startTime).localeCompare(String(b.startTime)));
    if(lessons) lessons.innerHTML=all.length?all.map(item => '<div class="item-row school-lesson-row"><div class="item-main"><strong>'+escapeHTML(item.title)+'</strong><small>'+escapeHTML(item.person+' · '+schoolDays[item.weekday]+' · '+item.startTime+'–'+item.endTime+(item.paused?' · Suspendu':'')+(item.endDate?' · Jusqu’au '+fsSafeDate(item.endDate):''))+'</small></div>'+
      fsAvatarMarkup(item.person,true)+'<button type="button" class="school-pause" data-school-action="lesson" data-school-id="'+escapeHTML(item.id)+'" data-school-value="'+(item.paused?'0':'1')+'"'+disabled+'>'+(item.paused?'Reprendre':'Suspendre')+'</button></div>').join(""):'<p class="empty-state">Ajoutez les cours et activités scolaires récurrentes.</p>';
    const work=schoolItems("schoolHomework").sort((a,b)=>Number(!!a.done)-Number(!!b.done)||String(a.date).localeCompare(String(b.date)));
    if(homework) homework.innerHTML=schoolHomeworkRows(work.filter(childMatches));
    renderChildNavigation();
    if(tasks) tasks.innerHTML=schoolHomeworkRows(work.filter(item=>!item.done));
    ["schoolLessonForm","schoolHomeworkForm"].forEach(id=>{const form=fs(id);if(form) form.querySelector("button").disabled=!!disabled;});
  }
  function renderSchoolChild(person,date) {
    const el=fs(person==="Emma"?"fsEmmaSchool":"fsJadeSchool"); if(!el)return;
    const lessons=schoolItems("schoolLessons").filter(item=>item.person===person&&schoolOccurs(item,date)).sort((a,b)=>String(a.startTime).localeCompare(String(b.startTime)));
    const work=schoolItems("schoolHomework").filter(item=>item.person===person&&!item.done&&item.date<=date).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    const lessonRows=lessons.map(item=>'<div class="fs-school-lesson"><span>'+escapeHTML(item.startTime)+'</span><strong>'+escapeHTML(item.title)+'</strong></div>').join("");
    const homeworkRows=work.map(item=>'<div class="fs-row">'+schoolToggle(item,true)+'<div class="fs-row-body"><strong>'+escapeHTML(item.title)+'</strong><small>'+escapeHTML("Devoir · "+fsSafeDate(item.date))+'</small></div></div>').join("");
    el.innerHTML='<h3>École · '+escapeHTML(fsSafeDate(date))+'</h3>'+(lessonRows||'<p class="fs-empty">Aucun cours renseigné.</p>')+(homeworkRows?'<h3>Devoirs à rendre</h3>'+homeworkRows:'');
  }
  function initializeSchool() {
    const lesson=fs("schoolLessonForm"), homework=fs("schoolHomeworkForm");
    const value=id=>fs(id).value;
    if(lesson) lesson.addEventListener("submit",async event=>{
      event.preventDefault();
      const title=value("schoolLessonTitle").trim(),person=value("schoolLessonPerson"),weekday=Number(value("schoolLessonDay"));
      const startTime=value("schoolLessonStart"),endTime=value("schoolLessonEnd"),startDate=value("schoolLessonFrom"),endDate=value("schoolLessonUntil");
      if(!title||["Emma","Jade"].indexOf(person)<0||!Number.isInteger(weekday)||weekday<0||weekday>6||!/^\d{2}:\d{2}$/.test(startTime)||!/^\d{2}:\d{2}$/.test(endTime)||endTime<=startTime||
        (startDate&&!routineDateValid(startDate))||(endDate&&!routineDateValid(endDate))||(startDate&&endDate&&endDate<startDate)) {schoolStatus("Vérifiez les horaires et les dates.");return;}
      const item={title,person,weekday,startTime,endTime,startDate,endDate,paused:false};
      if(await routineChange(makeId(),current=>current===null?item:undefined,"Cours ajouté.","schoolLessons")) {lesson.reset();childFormDefaults();childCloseEditor(lesson);}
    });
    if(homework) homework.addEventListener("submit",async event=>{
      event.preventDefault();
      const title=value("schoolHomeworkTitle").trim(),person=value("schoolHomeworkPerson"),date=value("schoolHomeworkDate");
      if(!title||["Emma","Jade"].indexOf(person)<0||!routineDateValid(date)){schoolStatus("Indiquez un élève et une date valide.");return;}
      const item={title,person,date,done:false,createdAt:Date.now()};
      if(await routineChange(makeId(),current=>current===null?item:undefined,"Devoir ajouté.","schoolHomework")) {homework.reset();childFormDefaults();childCloseEditor(homework);}
    });
    document.addEventListener("click",event=>{
      const button=event.target.closest("[data-school-action]");if(!button||button.disabled)return;
      const id=button.dataset.schoolId, value=button.dataset.schoolValue==="1";
      if(button.dataset.schoolAction==="homework") routineChange(id,current=>current?Object.assign({},current,{done:value}):undefined,value?"Devoir terminé.":"Devoir rétabli.","schoolHomework");
      if(button.dataset.schoolAction==="lesson") routineChange(id,current=>current?Object.assign({},current,{paused:value}):undefined,value?"Cours suspendu.":"Cours réactivé.","schoolLessons");
    });
  }


  // Rappels déterministes : pas de réseau ni d'appel IA pour calculer le résumé.
  const reminderExpanded = {home:false,screen:false};
  function reminderTomorrow(today) {
    const next = new Date(today+"T12:00:00"); next.setDate(next.getDate()+1); return localDateISO(next);
  }
  function buildFamilyReminders(today, matches) {
    const tomorrow=reminderTomorrow(today), urgent=[], upcoming=[];
    const push=(list, item, kind, rank, detail)=> {
      if(!item || !item.title || !matches(item)) return;
      list.push({title:String(item.title),person:item.person||"Famille",kind:kind,rank:rank,date:item.occurrenceDate||item.date||"",detail:detail||""});
    };
    (data.tasks||[]).forEach(item=>{
      if(!item||item.done)return;
      if(routineDateValid(item.date) && item.date<=today) push(urgent,item,"Tâche",item.date<today?0:1,item.date<today?"En retard":"Aujourd’hui");
      else if(item.date===tomorrow) push(upcoming,item,"Tâche",1,"À faire demain");
      else if(!item.date && item.priority==="high") push(urgent,item,"Tâche urgente",2,"Sans échéance");
    });
    schoolItems("schoolHomework").forEach(item=>{
      if(item.done || !routineDateValid(item.date))return;
      if(item.date<=today) push(urgent,item,"Devoir",item.date<today?0:1,item.date<today?"En retard":"À rendre aujourd’hui");
      else if(item.date===tomorrow) push(upcoming,item,"Devoir",0,"À rendre demain");
    });
    (data.childMissions||[]).forEach(item=>{
      if(!item||item.done||!routineDateValid(item.date))return;
      if(item.date<=today) push(urgent,item,"Mission",item.date<today?0:1,item.date<today?"En retard":"Aujourd’hui");
      else if(item.date===tomorrow) push(upcoming,item,"Mission",1,"À faire demain");
    });
    routineOccurrences(today).filter(item=>!item.done).forEach(item=>push(urgent,item,"Routine",3,"Aujourd’hui"));
    routineOccurrences(tomorrow).filter(item=>!item.done).forEach(item=>push(upcoming,item,"Routine",4,"Demain"));
    getEventsBetween(tomorrow,tomorrow).forEach(item=>push(upcoming,item,"Agenda",2,item.allDay?"Toute la journée":item.startTime||"Horaire libre"));
    schoolItems("schoolLessons").filter(item=>schoolOccurs(item,tomorrow)).forEach(item=>push(upcoming,item,"École",3,item.startTime||""));
    const sort=(a,b)=>a.rank-b.rank || a.date.localeCompare(b.date) || a.detail.localeCompare(b.detail) || a.title.localeCompare(b.title);
    return {today:today,tomorrow:tomorrow,urgent:urgent.sort(sort),upcoming:upcoming.sort(sort)};
  }
  function reminderAccess() {
    return !!(currentUser && currentUser.uid===ADMIN_UID && ((syncReady && userRef)||localDataAvailable));
  }
  function renderReminderPanel(mode) {
    const id=mode==="screen"?"fsReminders":"homeReminders";
    const container=fs(id); if(!container)return;
    const assistantButton=fs("homeReminderAssistant");
    if(!reminderAccess()) {
      container.innerHTML='<p class="reminder-empty">En attente des données familiales…</p>';
      if(mode==="home"&&assistantButton)assistantButton.disabled=true;
      return;
    }
    const result=buildFamilyReminders(localDateISO(new Date()), mode==="screen"?fsPersonMatches:homePersonMatches);
    const expanded=reminderExpanded[mode], limit=3;
    const group=(title,items,empty)=>'<div class="reminder-group"><div class="reminder-group-head"><h3>'+title+'</h3><span>'+items.length+'</span></div>'+
      (items.length?(expanded?items:items.slice(0,limit)).map(item=>'<div class="reminder-row'+(item.rank===0&&item.detail==="En retard"?' reminder-late':'')+'">'+
        fsAvatarMarkup(item.person,true)+'<div class="reminder-copy"><strong>'+escapeHTML(item.title)+'</strong><small>'+escapeHTML(item.kind+' · '+item.person+(item.detail?' · '+item.detail:''))+'</small></div></div>').join(""):'<p class="reminder-empty">'+empty+'</p>')+'</div>';
    const overflow=Math.max(0,result.urgent.length-limit)+Math.max(0,result.upcoming.length-limit);
    container.innerHTML='<div class="reminder-columns">'+group("À ne pas oublier",result.urgent,"Aucun rappel prioritaire.")+
      group("Demain",result.upcoming,"Rien de renseigné pour demain.")+'</div>'+
      (overflow?'<button type="button" class="reminder-more" data-reminder-expand="'+mode+'" aria-expanded="'+(expanded?"true":"false")+'">'+(expanded?"Voir moins":"Voir les "+overflow+" autres rappels")+'</button>':'');
    if(mode==="home"&&assistantButton)assistantButton.disabled=!syncReady||!userRef||(!result.urgent.length&&!result.upcoming.length);
  }
  function renderHomeReminders() {renderReminderPanel("home");}
  function initializeReminders() {
    document.addEventListener("click",event=>{
      const button=event.target.closest("[data-reminder-expand]");
      if(!button)return;
      const mode=button.dataset.reminderExpand;
      if(mode!=="home"&&mode!=="screen")return;
      reminderExpanded[mode]=!reminderExpanded[mode];renderReminderPanel(mode);refreshFamilyAvatars();
      const next=document.querySelector('[data-reminder-expand="'+mode+'"]');if(next)next.focus();
    });
    const button=fs("homeReminderAssistant");if(!button)return;
    button.addEventListener("click",()=>{
      if(!reminderAccess()||!syncReady||!userRef)return;
      const input=fs("familyAssistantInput"),status=fs("familyAssistantStatus");
      if(!input)return;
      const result=buildFamilyReminders(localDateISO(new Date()),homePersonMatches);
      const lines=(label,items)=>items.slice(0,8).map(item=>label+" : "+item.title.slice(0,110)+" ("+item.kind+", "+item.person+", "+item.detail+")");
      const details=lines("Aujourd’hui",result.urgent).concat(lines("Demain",result.upcoming));
      showPage("assistant");
      if(input.value.trim()) {if(status)status.textContent="Votre question précédente est toujours présente. Elle n’a pas été remplacée.";return;}
      input.value=("À partir de ces rappels ("+result.today+" / "+result.tomorrow+"), propose une courte liste de préparation pour demain. Ne suppose pas de matériel ou d’obligation non renseignée ; distingue les suggestions des faits.\n"+details.join("\n")).slice(0,1900);
      if(status)status.textContent="Brouillon préparé. Vérifiez le contenu avant de l’envoyer à l’assistant.";
    });
  }

  function initializeRoutines() {
    document.addEventListener("click", event => {
      const button = event.target.closest("[data-routine-action]");
      if (!button) return;
      const action = button.dataset.routineAction,id = button.dataset.routineId;
      if (action === "toggle") {
        const date = button.dataset.routineDate, done = button.dataset.routineComplete === "1";
        if (date !== localDateISO(new Date())) { renderAll(); return; }
        routineChange(id,current => {
          if (!current || !routineOccursOn(current,date)) return;
          const completed = Object.assign({},current.completed || {});
          if (done) completed[date] = true; else delete completed[date];
          return Object.assign({},current,{completed:completed});
        },done ? "Routine terminée pour aujourd’hui." : "Routine rétablie.");
      } else if (action === "pause") {
        const paused = button.dataset.routinePause === "1";
        routineChange(id,current => current ? Object.assign({},current,{paused:paused}) : undefined,
          paused ? "Routine suspendue." : "Routine réactivée.");
      }
    });
    let day = localDateISO(new Date());
    const refresh = () => {
      const now = localDateISO(new Date());
      if (now !== day) { day = now; renderAll(); }
    };
    setInterval(refresh,60000);
    document.addEventListener("visibilitychange",refresh);
    const frequency = document.getElementById("fsTaskRecurrence");
    if (frequency) frequency.addEventListener("change",() => {
      const label = fs("fsTaskDateLabel");
      if (label) label.textContent = frequency.value === "none" ? "Échéance (facultative)" : "Date de début (aujourd’hui par défaut)";
    });
  }

  document.getElementById("taskForm").addEventListener("submit", async event => {
  event.preventDefault();

  const title = document.getElementById("taskTitle").value.trim();
  const person = document.getElementById("taskPerson").value;
  const date = document.getElementById("taskDate").value;
  const priority = document.getElementById("taskPriority").value;

  if (!title) return;
  if (routineBusy) { routineStatus("Une routine est en cours d’enregistrement."); return; }
  const recurrence = document.getElementById("taskRecurrence");
  if (recurrence && recurrence.value !== "none") {
    if (await addRoutine(title,person,date,priority,recurrence.value)) event.target.reset();
    return;
  }

  data.tasks.push({
    id: makeId(),
    title,
    person,
    date,
    priority,
    done: false,
    createdAt: Date.now()
  });

  event.target.reset();
  save();
});

  // ==========================================
  // CALENDRIER ET PLANIFICATIONS
  // ==========================================

  const eventDateInput = document.getElementById("eventDate");
  const eventAllDayInput = document.getElementById("eventAllDay");
  const eventStartInput = document.getElementById("eventStartTime");
  const eventEndInput = document.getElementById("eventEndTime");

  let selectedPlanningDate = localDateISO(new Date());
let editingEventId = null;
  eventDateInput.value = selectedPlanningDate;
  eventStartInput.value = "09:00";
  eventEndInput.value = "10:00";

  // ==========================================
  // MOTEUR DES RÉCURRENCES
  // ==========================================

  function getDayDifference(startDate, targetDate) {
    const start = new Date(startDate + "T00:00:00Z");
    const target = new Date(targetDate + "T00:00:00Z");

    return Math.round((target - start) / 86400000);
  }

  function eventOccursOnDate(item, dateISO) {
    if (!item || !item.date || dateISO < item.date) {
      return false;
    }

    if (item.recurrenceEnd && dateISO > item.recurrenceEnd) {
      return false;
    }

    const recurrence = item.recurrence || "none";

    if (recurrence === "none") {
      return dateISO === item.date;
    }

    const difference = getDayDifference(item.date, dateISO);

    if (recurrence === "daily") {
      return difference >= 0;
    }

    if (recurrence === "weekly") {
      return difference % 7 === 0;
    }

    if (recurrence === "biweekly") {
      return difference % 14 === 0;
    }

    if (recurrence === "monthly") {
      const start = new Date(item.date + "T12:00:00");
      const target = new Date(dateISO + "T12:00:00");

      return (
        start.getDate() === target.getDate() &&
        target.getMonth() + target.getFullYear() * 12 >=
        start.getMonth() + start.getFullYear() * 12
      );
    }

    return dateISO === item.date;
  }

  function getEventsBetween(startISO, endISO) {
    const results = [];
    const current = new Date(startISO + "T12:00:00");
    const end = new Date(endISO + "T12:00:00");

    while (current <= end) {
      const dateISO = localDateISO(current);

      data.events.forEach(item => {
        if (eventOccursOnDate(item, dateISO)) {
          results.push({
            ...item,
            occurrenceDate: dateISO
          });
        }
      });

      current.setDate(current.getDate() + 1);
    }

    return results;
  }

  // ==========================================
  // CALENDRIER MENSUEL INTERACTIF
  // ==========================================

  let calendarSelectedDate = localDateISO(new Date());
  let calendarMonthDate = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1
  );

  function getPersonColorClass(person) {
    const colors = {
      "Famille": "family",
      "Grégory": "gregory",
      "Marion": "marion",
      "Emma": "emma",
      "Jade": "jade",
      "Vaïko": "vaiko"
    };

    return "person-color-" + (colors[person] || "family");
  }

  function renderMonthlyCalendar() {
    const grid = document.getElementById("calendarMonthGrid");
    const title = document.getElementById("calendarMonthTitle");
    const selectedTitle = document.getElementById("calendarSelectedDate");
    const selectedEvents = document.getElementById("calendarSelectedEvents");

    if (!grid || !title || !selectedTitle || !selectedEvents) return;

    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();

    title.textContent = new Intl.DateTimeFormat("fr-FR", {
      month: "long",
      year: "numeric"
    }).format(calendarMonthDate);

    const firstDay = new Date(year, month, 1);
    const offset = (firstDay.getDay() + 6) % 7;

    const gridStart = new Date(year, month, 1 - offset);
    const gridEnd = new Date(gridStart);
    gridEnd.setDate(gridStart.getDate() + 41);

    const startISO = localDateISO(gridStart);
    const endISO = localDateISO(gridEnd);
    const monthlyEvents = getEventsBetween(startISO, endISO);

    const eventsByDate = {};

    monthlyEvents.forEach(item => {
      if (!eventsByDate[item.occurrenceDate]) {
        eventsByDate[item.occurrenceDate] = [];
      }
      eventsByDate[item.occurrenceDate].push(item);
    });

    const todayISO = localDateISO(new Date());

    grid.innerHTML = Array.from({ length: 42 }, (_, index) => {
      const day = new Date(gridStart);
      day.setDate(gridStart.getDate() + index);

      const iso = localDateISO(day);
      const dayEvents = eventsByDate[iso] || [];

      const classes = [
        "calendar-day",
        day.getMonth() !== month ? "outside-month" : "",
        iso === todayISO ? "today" : "",
        iso === calendarSelectedDate ? "selected" : ""
      ].filter(Boolean).join(" ");

       
      const dots = dayEvents
        .slice(0, 3)
        .map(item =>
          `<span class="calendar-day-dot ${getPersonColorClass(item.person)}"></span>`
        )
        .join("");


      return `
        <button type="button"
          class="${classes}"
          data-calendar-date="${iso}"
          aria-label="${day.getDate()} ${new Intl.DateTimeFormat("fr-FR", {
            month: "long"
          }).format(day)}${dayEvents.length ? ", " + dayEvents.length + " activité(s)" : ""}">

          <span class="calendar-day-number">${day.getDate()}</span>
          <span class="calendar-day-dots">${dots}</span>
        </button>
      `;
    }).join("");

    const selected = new Date(calendarSelectedDate + "T12:00:00");

    selectedTitle.textContent = new Intl.DateTimeFormat("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(selected);

    const selectedDayEvents = (eventsByDate[calendarSelectedDate] || [])
      .sort((a, b) =>
        String(a.startTime || "").localeCompare(String(b.startTime || ""))
      );

    
selectedEvents.innerHTML = selectedDayEvents.length
  ? selectedDayEvents.map(item => {
      const time = item.allDay
        ? "Toute la journée"
        : item.startTime || "Horaire libre";

      const details = [
        time,
        item.person || "Famille",
        item.location || ""
      ].filter(Boolean).map(escapeHTML).join(" · ");

      return `
        <div class="compact-item calendar-event-trigger"
          data-event-id="${escapeHTML(item.id)}"
          data-occurrence-date="${item.occurrenceDate}"
          role="button" tabindex="0">
          <span class="compact-dot"></span>
          <div>
            <strong>${escapeHTML(item.title)}</strong>
            <small>${details}</small>
          </div>
        </div>
      `;
    }).join("")
  : '<p class="empty-state">Aucune activité prévue ce jour-là.</p>';

  }
  
  // ==========================================
  // CALENDRIER HEBDOMADAIRE
  // ==========================================

  function getMonday(date) {
    const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = (monday.getDay() + 6) % 7;
    monday.setDate(monday.getDate() - day);
    return monday;
  }

  let calendarWeekStart = getMonday(new Date());

  function renderWeeklyCalendar() {
    const container = document.getElementById("calendarWeekDays");
    const title = document.getElementById("calendarWeekTitle");

    if (!container || !title) return;

    const weekEnd = new Date(calendarWeekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    const startISO = localDateISO(calendarWeekStart);
    const endISO = localDateISO(weekEnd);

    const formatter = new Intl.DateTimeFormat("fr-FR", {
      day: "numeric",
      month: "long"
    });

    title.textContent =
      formatter.format(calendarWeekStart) + " – " +
      new Intl.DateTimeFormat("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric"
      }).format(weekEnd);

    const events = getEventsBetween(startISO, endISO);
    const todayISO = localDateISO(new Date());

    container.innerHTML = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(calendarWeekStart);
      day.setDate(day.getDate() + index);

      const iso = localDateISO(day);

      const dayEvents = events
        .filter(item => item.occurrenceDate === iso)
        .sort((a, b) =>
          String(a.startTime || "").localeCompare(String(b.startTime || ""))
        );

      const dayTitle = new Intl.DateTimeFormat("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long"
      }).format(day);

      const eventHTML = dayEvents.length
  ? dayEvents.map(item => {
      const time = item.allDay
        ? "Toute la journée"
        : item.startTime || "Horaire libre";

      const details = [
        time,
        item.person || "Famille",
        item.location || ""
      ].filter(Boolean).map(escapeHTML).join(" · ");

      return `
        <div class="calendar-week-event ${getPersonColorClass(item.person)} calendar-event-trigger"
          data-event-id="${escapeHTML(item.id)}"
          data-occurrence-date="${item.occurrenceDate}"
          role="button" tabindex="0">
          <strong>${escapeHTML(item.title)}</strong>
          <small>${details}</small>
        </div>
      `;
    }).join("")
  : '<p class="calendar-week-empty">Aucune activité prévue</p>';

      return `
        <article class="calendar-week-day ${iso === todayISO ? "is-today" : ""}">
          <div class="calendar-week-day-header">
            <strong>${escapeHTML(dayTitle)}</strong>
            <span>${dayEvents.length} activité(s)</span>
          </div>
          ${eventHTML}
        </article>
      `;
    }).join("");
  }

  document.getElementById("calendarMonthGrid")
    .addEventListener("click", event => {
      const button = event.target.closest("[data-calendar-date]");
      if (!button) return;

      calendarSelectedDate = button.dataset.calendarDate;
      const selected = new Date(calendarSelectedDate + "T12:00:00");

      calendarMonthDate = new Date(
        selected.getFullYear(),
        selected.getMonth(),
        1
      );

      eventDateInput.value = calendarSelectedDate;
      renderMonthlyCalendar();
    });

  document.getElementById("calendarPrevMonth")
    .addEventListener("click", () => {
      calendarMonthDate = new Date(
        calendarMonthDate.getFullYear(),
        calendarMonthDate.getMonth() - 1,
        1
      );

      calendarSelectedDate = localDateISO(calendarMonthDate);
      renderMonthlyCalendar();
    });

  document.getElementById("calendarNextMonth")
    .addEventListener("click", () => {
      calendarMonthDate = new Date(
        calendarMonthDate.getFullYear(),
        calendarMonthDate.getMonth() + 1,
        1
      );

      calendarSelectedDate = localDateISO(calendarMonthDate);
      renderMonthlyCalendar();
    });

  document.getElementById("calendarToday")
    .addEventListener("click", () => {
      calendarSelectedDate = localDateISO(new Date());

      calendarMonthDate = new Date(
        new Date().getFullYear(),
        new Date().getMonth(),
        1
      );

      eventDateInput.value = calendarSelectedDate;
      renderMonthlyCalendar();
    });

  // ==========================================
  // NAVIGATION MOIS / SEMAINE
  // ==========================================

  const calendarMonthView = document.getElementById("calendarOverview");
  const calendarWeekView = document.getElementById("calendarWeekView");

  const showMonthButton = document.getElementById("calendarShowMonth");
  const showWeekButton = document.getElementById("calendarShowWeek");

  
function switchCalendarView(view) {
    const showMonth = view === "month";

    calendarMonthView.hidden = !showMonth;
    calendarWeekView.hidden = showMonth;

    showMonthButton.classList.toggle("active", showMonth);
    showWeekButton.classList.toggle("active", !showMonth);

    if (!showMonth) {
      const selectedDate = new Date(
        calendarSelectedDate + "T12:00:00"
      );

      calendarWeekStart = getMonday(selectedDate);
      renderWeeklyCalendar();
    }
  }


  showMonthButton.addEventListener("click", () => {
    switchCalendarView("month");
  });

  showWeekButton.addEventListener("click", () => {
    switchCalendarView("week");
  });

  document.getElementById("calendarPrevWeek")
    .addEventListener("click", () => {
      calendarWeekStart.setDate(calendarWeekStart.getDate() - 7);
      renderWeeklyCalendar();
    });

  document.getElementById("calendarNextWeek")
    .addEventListener("click", () => {
      calendarWeekStart.setDate(calendarWeekStart.getDate() + 7);
      renderWeeklyCalendar();
    });

  document.getElementById("calendarCurrentWeek")
    .addEventListener("click", () => {
      calendarWeekStart = getMonday(new Date());
      renderWeeklyCalendar();
    });

  // ==========================================
  // CHOIX DE RÉCURRENCE
  // ==========================================

  const eventRecurrenceInput =
    document.getElementById("eventRecurrence");

  const eventRecurrenceEndInput =
    document.getElementById("eventRecurrenceEnd");

  const eventRecurrenceEndField =
    document.getElementById("eventRecurrenceEndField");

  function updateRecurrenceFields() {
    const recurring = eventRecurrenceInput.value !== "none";

    eventRecurrenceEndField.hidden = !recurring;

    if (!recurring) {
      eventRecurrenceEndInput.value = "";
    }
  }

  eventRecurrenceInput.addEventListener(
    "change",
    updateRecurrenceFields
  );

  updateRecurrenceFields();

  function updateTimeFields() {
    const disabled = eventAllDayInput.checked;

    eventStartInput.disabled = disabled;
    eventEndInput.disabled = disabled;

    document.getElementById("eventStartField")
      .classList.toggle("field-disabled", disabled);

    document.getElementById("eventEndField")
      .classList.toggle("field-disabled", disabled);
  }

  eventAllDayInput.addEventListener("change", updateTimeFields);

  document.getElementById("openPlanningForm").addEventListener("click", () => {
    showPage("calendar");
    document.getElementById("eventTitle").focus();
  });


  // ==========================================
  // SAISIE VOCALE DES PLANIFICATIONS
  // ==========================================

  const voicePlanningButton =
    document.getElementById("voicePlanningButton");

  let voiceRecognition = null;

  const voiceStatus = document.createElement("small");
  voiceStatus.id = "voicePlanningStatus";
  voiceStatus.textContent = "Dictez un rendez-vous en appuyant sur le micro.";
  voiceStatus.style.display = "block";
  voiceStatus.style.marginTop = "8px";
  voiceStatus.style.color = "#718477";

  voicePlanningButton.insertAdjacentElement("afterend", voiceStatus);

  function parseVoicePlanning(transcript) {
    let text = transcript.trim();
    const lower = text.toLocaleLowerCase("fr-FR");

    const today = new Date();
    let eventDate = new Date(today);

    // Détection de la date
    const dateMatch = lower.match(
      /\b(aujourd'hui|demain|après-demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/
    );

    if (dateMatch) {
      const dayName = dateMatch[0];

      if (dayName === "demain") {
        eventDate.setDate(today.getDate() + 1);
      } else if (dayName === "après-demain") {
        eventDate.setDate(today.getDate() + 2);
      } else if (dayName !== "aujourd'hui") {
        const days = [
          "dimanche", "lundi", "mardi", "mercredi",
          "jeudi", "vendredi", "samedi"
        ];
        const targetDay = days.indexOf(dayName);
        let difference = (targetDay - today.getDay() + 7) % 7;
        if (difference === 0) difference = 7;
        eventDate.setDate(today.getDate() + difference);
      }

      text = text.replace(dateMatch[0], "");
    }

    // Détection d'une date chiffrée : 12/12 ou 12/12/2026
    const numericDate = lower.match(
      /\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{4}))?\b/
    );

    if (numericDate) {
      const year = numericDate[3]
        ? Number(numericDate[3])
        : today.getFullYear();

      eventDate = new Date(
        year,
        Number(numericDate[2]) - 1,
        Number(numericDate[1])
      );

      if (!numericDate[3] && eventDate < today) {
        eventDate.setFullYear(eventDate.getFullYear() + 1);
      }

      text = text.replace(numericDate[0], "");
    }

    // Détection de l'heure : 14h, 14 heures, 14h30, 14:30
    let startTime = "";
    const timeMatch = lower.match(
      /\b([01]?\d|2[0-3])(?:\s*h(?:eures?)?\s*(\d{1,2})?|:(\d{2}))\b/
    );

    if (timeMatch) {
      const hour = Number(timeMatch[1]);
      const minutes = Number(timeMatch[2] || timeMatch[3] || 0);

      if (minutes < 60) {
        startTime =
          String(hour).padStart(2, "0") + ":" +
          String(minutes).padStart(2, "0");
      }

      text = text.replace(timeMatch[0], "");
    }

    // Détection de la personne concernée
    let person = "Famille";

    const people = [
      ["Grégory", /\b(grégory|gregory)\b/i],
      ["Marion", /\bmarion\b/i],
      ["Emma", /\bemma\b/i],
      ["Jade", /\bjade\b/i],
      ["Vaïko", /\b(vaïko|vaiko)\b/i]
    ];

    for (const [name, pattern] of people) {
      if (pattern.test(text)) {
        person = name;
        text = text.replace(pattern, "");
        break;
      }
    }

    // Détection simple du lieu après "à"
    let location = "";
    const locationMatch = text.match(/\bà\s+([A-ZÀ-Ý][\wÀ-ÿ-]*(?:\s+[A-ZÀ-Ý][\wÀ-ÿ-]*)*)$/);

    if (locationMatch) {
      location = locationMatch[1].trim();
      text = text.replace(locationMatch[0], "");
    }

    // Nettoyage du titre
    text = text
      .replace(/\b(pour|le|la|les|un|une|à|au|aux)\b/gi, " ")
      .replace(/\s+/g, " ")
      .replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "")
      .trim();

    if (!text) {
      text = transcript.trim();
    }

    const dateISO =
      eventDate.getFullYear() + "-" +
      String(eventDate.getMonth() + 1).padStart(2, "0") + "-" +
      String(eventDate.getDate()).padStart(2, "0");

    return {
      title: text.charAt(0).toUpperCase() + text.slice(1),
      date: dateISO,
      person,
      startTime,
      location
    };
  }

  voicePlanningButton.addEventListener("click", () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      voiceStatus.textContent =
        "La dictée vocale n'est pas disponible dans ce navigateur. Utilise le micro du clavier de l'iPhone.";
      return;
    }

    if (voiceRecognition) {
      voiceRecognition.abort();
    }

    voiceRecognition = new SpeechRecognition();
    voiceRecognition.lang = "fr-FR";
    voiceRecognition.continuous = false;
    voiceRecognition.interimResults = false;
    voiceRecognition.maxAlternatives = 1;

    voicePlanningButton.disabled = true;
    voicePlanningButton.innerHTML = "<span>🎙️</span><span>Écoute…</span>";
    voiceStatus.textContent = "Je t'écoute…";

    voiceRecognition.onresult = event => {
      const transcript = event.results[0][0].transcript;
      const result = parseVoicePlanning(transcript);

      showPage("calendar");

      document.getElementById("eventTitle").value = result.title;
      eventDateInput.value = result.date;
      document.getElementById("eventPerson").value = result.person;

      if (result.startTime) {
        eventStartInput.value = result.startTime;

        const end = new Date("2000-01-01T" + result.startTime);
        end.setHours(end.getHours() + 1);

        eventEndInput.value =
          String(end.getHours()).padStart(2, "0") + ":" +
          String(end.getMinutes()).padStart(2, "0");
      }

      if (result.location) {
        document.getElementById("eventLocation").value =
          result.location;
      }

      document.getElementById("eventNotes").value =
        "Saisie vocale : " + transcript;

      voiceStatus.textContent =
        "Dictée reçue. Vérifie les informations avant d'enregistrer.";

      document.getElementById("eventForm").scrollIntoView({
        behavior: "smooth",
        block: "start"
      });

      document.getElementById("eventTitle").focus();
    };

    voiceRecognition.onerror = event => {
      voiceStatus.textContent =
        event.error === "not-allowed"
          ? "Autorise l'accès au microphone dans les réglages de Safari."
          : "La reconnaissance vocale n'a pas fonctionné. Tu peux réessayer.";
    };

    voiceRecognition.onend = () => {
      voicePlanningButton.disabled = false;
      voicePlanningButton.innerHTML = "<span>🎙️</span><span>Dicter</span>";
    };

    try {
      voiceRecognition.start();
    } catch (error) {
      voiceStatus.textContent =
        "Impossible de démarrer le micro. Réessaie dans quelques instants.";
      voicePlanningButton.disabled = false;
      voicePlanningButton.innerHTML = "<span>🎙️</span><span>Dicter</span>";
    }
  });

// ==========================================
// MICRO CENTRAL — ÉVÉNEMENTS ET TÂCHES
// ==========================================

const quickVoiceButton =
  document.getElementById("quickVoiceButton");

let quickVoiceRecognition = null;

if (quickVoiceButton) {
  quickVoiceButton.addEventListener("click", () => {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("La dictée vocale n'est pas disponible dans ce navigateur.");
      return;
    }

    if (quickVoiceRecognition) {
      quickVoiceRecognition.abort();
    }

    quickVoiceRecognition = new SpeechRecognition();
    quickVoiceRecognition.lang = "fr-FR";
    quickVoiceRecognition.continuous = false;
    quickVoiceRecognition.interimResults = false;
    quickVoiceRecognition.maxAlternatives = 1;

    quickVoiceButton.disabled = true;
    quickVoiceButton.innerHTML = "<span>🔴</span>";

    quickVoiceRecognition.onresult = event => {
      const transcript =
        event.results[0][0].transcript.trim();

      const lower = transcript.toLocaleLowerCase("fr-FR");

      const taskIntent =
        /\b(penser à|pense à|n'oublie pas|ne pas oublier|il faut|tâche|tache|rappeler|préparer|preparer|ranger|nettoyer|payer|sortir les poubelles|faire)\b/i.test(lower);

      const eventIntent =
        /\b(rendez-vous|rdv|réunion|anniversaire|match|entraînement|entrainement|spectacle|sortie|visite|consultation|dentiste|médecin|medecin|école|ecole|danse|concert|mariage)\b/i.test(lower);

      // ==================================
      // PRÉPARATION D'UNE TÂCHE
      // ==================================

      if (taskIntent && !eventIntent) {
        const parsed = parseVoicePlanning(transcript);

        let title = transcript
          .replace(/^(ajoute|ajouter|crée|créer|une tâche|tâche|tache|pense à|penser à|il faut|n'oublie pas de|ne pas oublier de)\s*/i, "")
          .replace(/\b(aujourd'hui|demain|après-demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/gi, "")
          .replace(/\b([01]?\d|2[0-3])(?:\s*h(?:eures?)?\s*\d{0,2}|:\d{2})\b/gi, "")
          .replace(/\b(grégory|gregory|marion|emma|jade|vaïko|vaiko)\b/gi, "")
          .replace(/\s+/g, " ")
          .replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "")
          .trim();

        if (!title) title = transcript;

        const hasDate =
          /\b(aujourd'hui|demain|après-demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/i.test(lower) ||
          /\b\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{4})?\b/.test(lower);

        let person = "Famille";

        const people = [
          ["Grégory", /\b(grégory|gregory)\b/i],
          ["Marion", /\bmarion\b/i],
          ["Emma", /\bemma\b/i],
          ["Jade", /\bjade\b/i],
          ["Vaïko", /\b(vaïko|vaiko)\b/i]
        ];

        for (const [name, pattern] of people) {
          if (pattern.test(lower)) {
            person = name;
            break;
          }
        }

        let priority = "normal";

        if (/\b(urgent|urgente|prioritaire|important)\b/i.test(lower)) {
          priority = "high";
        } else if (/\b(pas urgent|priorité basse|priorite basse)\b/i.test(lower)) {
          priority = "low";
        }

        showPage("tasks");

        document.getElementById("taskTitle").value =
          title.charAt(0).toUpperCase() + title.slice(1);

        document.getElementById("taskPerson").value = person;

        document.getElementById("taskDate").value =
          hasDate ? parsed.date : "";

        document.getElementById("taskPriority").value =
          priority;

        document.getElementById("taskForm").scrollIntoView({
          behavior: "smooth",
          block: "start"
        });

        document.getElementById("taskTitle").focus();

        alert("Tâche préparée ! Vérifie les informations avant de l'ajouter.");
      }

      // ==================================
      // PRÉPARATION D'UN ÉVÉNEMENT
      // ==================================

      else {
        const result = parseVoicePlanning(transcript);

        showPage("calendar");

        document.getElementById("eventTitle").value =
          result.title;

        eventDateInput.value = result.date;

        document.getElementById("eventPerson").value =
          result.person;

        if (result.startTime) {
          eventStartInput.value = result.startTime;

          const end = new Date(
            "2000-01-01T" + result.startTime
          );

          end.setHours(end.getHours() + 1);

          eventEndInput.value =
            String(end.getHours()).padStart(2, "0") + ":" +
            String(end.getMinutes()).padStart(2, "0");
        }

        if (result.location) {
          document.getElementById("eventLocation").value =
            result.location;
        }

        document.getElementById("eventNotes").value =
          "Saisie vocale : " + transcript;

        document.getElementById("eventForm").scrollIntoView({
          behavior: "smooth",
          block: "start"
        });

        document.getElementById("eventTitle").focus();

        alert("Événement préparé ! Vérifie les informations avant de l'enregistrer.");
      }
    };

    quickVoiceRecognition.onerror = event => {
      alert(
        event.error === "not-allowed"
          ? "Autorise l'accès au microphone dans les réglages de Safari."
          : "La reconnaissance vocale n'a pas fonctionné. Réessaie."
      );
    };

    quickVoiceRecognition.onend = () => {
      quickVoiceButton.disabled = false;
      quickVoiceButton.innerHTML = "<span>🎙️</span>";
    };

    try {
      quickVoiceRecognition.start();
    } catch (error) {
      quickVoiceButton.disabled = false;
      quickVoiceButton.innerHTML = "<span>🎙️</span>";
      alert("Impossible de démarrer le micro. Réessaie.");
    }
  });
}
  
  function resetEventForm() {
    editingEventId = null;

    const form = document.getElementById("eventForm");
    form.reset();

    eventDateInput.value = selectedPlanningDate;
    eventStartInput.value = "09:00";
    eventEndInput.value = "10:00";

    document.getElementById("eventSubmitButton").textContent =
      "＋ Enregistrer la planification";

    document.getElementById("cancelEventEdit").hidden = true;

    updateTimeFields();
    updateRecurrenceFields();
  }

  function editEvent(id) {
    const item = data.events.find(event => event.id === id);
    if (!item) return;

    editingEventId = id;

    document.getElementById("eventTitle").value = item.title || "";
    eventDateInput.value = item.date || "";
    document.getElementById("eventPerson").value = item.person || "Famille";
    eventAllDayInput.checked = Boolean(item.allDay);
    eventStartInput.value = item.startTime || "";
    eventEndInput.value = item.endTime || "";
    document.getElementById("eventLocation").value = item.location || "";
    document.getElementById("eventNotes").value = item.notes || "";
    eventRecurrenceInput.value = item.recurrence || "none";
    eventRecurrenceEndInput.value = item.recurrenceEnd || "";

    document.getElementById("eventSubmitButton").textContent =
      "Enregistrer les modifications";

    document.getElementById("cancelEventEdit").hidden = false;

    updateTimeFields();
    updateRecurrenceFields();

    showPage("calendar");
    document.getElementById("eventTitle").focus();

    document.getElementById("eventForm").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
  // ==========================================
  // FICHE DÉTAILLÉE DES ACTIVITÉS
  // ==========================================

  const eventDetailOverlay =
    document.getElementById("eventDetailOverlay");

  const eventDetailTitle =
    document.getElementById("eventDetailTitle");

  const eventDetailContent =
    document.getElementById("eventDetailContent");

  const eventDetailEdit =
    document.getElementById("eventDetailEdit");

  let selectedDetailEventId = null;

  function closeEventDetail() {
    if (!eventDetailOverlay) return;

    eventDetailOverlay.hidden = true;
    selectedDetailEventId = null;
  }

  function openEventDetail(id, occurrenceDate) {
    const item = data.events.find(event => event.id === id);

    if (!item || !eventDetailOverlay) return;

    selectedDetailEventId = id;

    const displayDate = occurrenceDate || item.date;
    const dateObject = new Date(displayDate + "T12:00:00");

    const formattedDate = new Intl.DateTimeFormat("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(dateObject);

    const time = item.allDay
      ? "Toute la journée"
      : item.startTime
        ? item.startTime + (item.endTime ? " – " + item.endTime : "")
        : "Horaire libre";

    function detailRow(label, value) {
      if (!value) return "";

      return `
        <div class="event-detail-row">
          <small>${escapeHTML(label)}</small>
          <strong>${escapeHTML(value)}</strong>
        </div>
      `;
    }

    eventDetailTitle.textContent = item.title || "Activité";

    eventDetailContent.innerHTML = `
      <div class="event-detail-info">
        ${detailRow("Date", formattedDate)}
        ${detailRow("Horaire", time)}
        ${detailRow("Personne concernée", item.person || "Famille")}
        ${detailRow("Lieu", item.location)}
        ${item.notes ? `
          <div class="event-detail-row">
            <small>Notes</small>
            <p>${escapeHTML(item.notes).replace(/\n/g, "<br>")}</p>
          </div>
        ` : ""}
      </div>
    `;

    eventDetailOverlay.hidden = false;
  }

  function handleCalendarEventClick(event) {
    const activity = event.target.closest("[data-event-id]");
    if (!activity) return;

    openEventDetail(
      activity.dataset.eventId,
      activity.dataset.occurrenceDate
    );
  }

  function handleCalendarEventKeydown(event) {
    if (event.key !== "Enter" && event.key !== " ") return;

    const activity = event.target.closest("[data-event-id]");
    if (!activity) return;

    event.preventDefault();

    openEventDetail(
      activity.dataset.eventId,
      activity.dataset.occurrenceDate
    );
  }

  const monthlyEventContainer =
    document.getElementById("calendarSelectedEvents");

  const weeklyEventContainer =
    document.getElementById("calendarWeekDays");

  [monthlyEventContainer, weeklyEventContainer].forEach(container => {
    if (!container) return;

    container.addEventListener("click", handleCalendarEventClick);
    container.addEventListener("keydown", handleCalendarEventKeydown);
  });

  document.getElementById("closeEventDetail")
    .addEventListener("click", closeEventDetail);

  document.getElementById("eventDetailCloseButton")
    .addEventListener("click", closeEventDetail);

  eventDetailOverlay.addEventListener("click", event => {
    if (event.target === eventDetailOverlay) {
      closeEventDetail();
    }
  });

  eventDetailEdit.addEventListener("click", () => {
    const id = selectedDetailEventId;

    closeEventDetail();

    if (id) {
      editEvent(id);
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !eventDetailOverlay.hidden) {
      closeEventDetail();
    }
  });
  document.getElementById("cancelEventEdit").addEventListener("click", () => {
    resetEventForm();
  });

  document.getElementById("eventsList").addEventListener("click", event => {
    const button = event.target.closest("[data-edit-event]");
    if (!button) return;

    editEvent(button.dataset.editEvent);
  });

  document.getElementById("eventForm").addEventListener("submit", event => {
    event.preventDefault();

    const title = document.getElementById("eventTitle").value.trim();
    const date = eventDateInput.value;
    const person = document.getElementById("eventPerson").value;
    const allDay = eventAllDayInput.checked;

    const startTime = allDay ? "" : eventStartInput.value;
    const endTime = allDay ? "" : eventEndInput.value;

    const recurrence = eventRecurrenceInput.value;
    const recurrenceEnd = eventRecurrenceEndInput.value;

    if (!title || !date) return;

    if (!allDay && startTime && endTime && endTime <= startTime) {
      alert("L'heure de fin doit être après l'heure de début.");
      return;
    }

    if (recurrenceEnd && recurrenceEnd < date) {
      alert("La date de fin doit être après la date de départ.");
      return;
    }

    const eventData = {
      title,
      date,
      person,
      allDay,
      startTime,
      endTime,
      location: document.getElementById("eventLocation").value.trim(),
      notes: document.getElementById("eventNotes").value.trim(),
      recurrence,
      recurrenceEnd
    };

    if (editingEventId) {
      const index = data.events.findIndex(item => item.id === editingEventId);

      if (index !== -1) {
        data.events[index] = {
          ...data.events[index],
          ...eventData
        };
      }
    } else {
      data.events.push({
        id: makeId(),
        ...eventData
      });
    }

    resetEventForm();
    save();
  });


  // ==========================================
  // COURSES
  // ==========================================

  document.getElementById("shoppingForm").addEventListener("submit", event => {
    event.preventDefault();

    const title = document.getElementById("shoppingTitle").value.trim();

    if (!title) return;

    data.shopping.push({
      id: makeId(),
      title,
      done: false
    });

    event.target.reset();
    save();
  });
const shoppingNoteInput = document.getElementById("shoppingNote");
const saveShoppingNoteButton = document.getElementById("saveShoppingNote");
const shoppingNoteStatus = document.getElementById("shoppingNoteStatus");

if (shoppingNoteInput && saveShoppingNoteButton) {
  saveShoppingNoteButton.addEventListener("click", () => {
    data.shoppingNote = shoppingNoteInput.value.trim();

    save();

    if (shoppingNoteStatus) {
      shoppingNoteStatus.textContent = "Note enregistrée et partagée avec la famille.";
    }
  });
}

  // ==========================================
  // NOUVEAUX MODULES FAMILIAUX
  // ==========================================

  // MAISON : équipements
  document.getElementById("houseEquipmentForm").addEventListener("submit", event => {
    event.preventDefault();

    const name = document.getElementById("houseEquipmentName").value.trim();
    const date = document.getElementById("houseEquipmentDate").value;

    if (!name) return;

    data.houseEquipment.push({
      id: makeId(),
      name,
      date
    });

    event.target.reset();
    save();
  });

  // MAISON : entretien et réparations
  document.getElementById("houseMaintenanceForm").addEventListener("submit", event => {
    event.preventDefault();

    const title = document.getElementById("houseMaintenanceTitle").value.trim();
    if (!title) return;

    data.houseMaintenance.push({
      id: makeId(),
      title,
      date: document.getElementById("houseMaintenanceDate").value,
      type: document.getElementById("houseMaintenanceType").value,
      done: false
    });

    event.target.reset();
    save();
  });

  // BLOC-NOTES FAMILIAL
  document.getElementById("familyNoteForm").addEventListener("submit", event => {
    event.preventDefault();

    const title = document.getElementById("familyNoteTitle").value.trim();
    const content = document.getElementById("familyNoteContent").value.trim();

    if (!title || !content) return;

    data.familyNotes.unshift({
      id: makeId(),
      title,
      content,
      category: document.getElementById("familyNoteCategory").value,
      date: localDateISO(new Date())
    });

    event.target.reset();
    save();
  });

  // VÉHICULES : ajout
  document.getElementById("vehicleForm").addEventListener("submit", event => {
    event.preventDefault();

    const name = document.getElementById("vehicleName").value.trim();
    if (!name) return;

    data.vehicles.push({
      id: makeId(),
      name,
      plate: document.getElementById("vehiclePlate").value.trim(),
      mileage: document.getElementById("vehicleMileage").value
    });

    event.target.reset();
    save();
  });

  // VÉHICULES : échéances
  document.getElementById("vehicleMaintenanceForm").addEventListener("submit", event => {
    event.preventDefault();

    const vehicleId = document.getElementById("vehicleMaintenanceVehicle").value;
    const title = document.getElementById("vehicleMaintenanceTitle").value.trim();

    if (!vehicleId || !title) return;

    data.vehicleMaintenance.push({
      id: makeId(),
      vehicleId,
      title,
      date: document.getElementById("vehicleMaintenanceDate").value,
      mileage: document.getElementById("vehicleMaintenanceMileage").value,
      done: false
    });

    event.target.reset();
    save();
  });

  // ESPACE ENFANTS : missions
  document.getElementById("childMissionForm").addEventListener("submit", event => {
    event.preventDefault();

    const title = document.getElementById("childMissionTitle").value.trim();
    if (!title) return;

    data.childMissions.push({
      id: makeId(),
      title,
      person: document.getElementById("childMissionPerson").value,
      points: Number(document.getElementById("childMissionPoints").value) || 1,
      date: document.getElementById("childMissionDate").value,
      done: false
    });

    event.target.reset();
    document.getElementById("childMissionPoints").value = 1;
    childFormDefaults();childCloseEditor(event.target);
    save();
  });

  // ESPACE ENFANTS : objectifs
  document.getElementById("childGoalForm").addEventListener("submit", event => {
    event.preventDefault();

    const title = document.getElementById("childGoalTitle").value.trim();
    if (!title) return;

    data.childGoals.push({
      id: makeId(),
      title,
      person: document.getElementById("childGoalPerson").value,
      points: Number(document.getElementById("childGoalPoints").value) || 10
    });

    event.target.reset();
    document.getElementById("childGoalPoints").value = 10;
    childFormDefaults();childCloseEditor(event.target);
    save();
  });

  // Validation des entretiens et des missions
  document.addEventListener("click", event => {
    const houseButton = event.target.closest("[data-house-toggle]");
    if (houseButton) {
      const item = data.houseMaintenance.find(
        entry => entry.id === houseButton.dataset.houseToggle
      );
      if (item) {
        item.done = !item.done;
        save();
      }
      return;
    }

    const vehicleButton = event.target.closest("[data-vehicle-toggle]");
    if (vehicleButton) {
      const item = data.vehicleMaintenance.find(
        entry => entry.id === vehicleButton.dataset.vehicleToggle
      );
      if (item) {
        item.done = !item.done;
        save();
      }
      return;
    }

    const missionButton = event.target.closest("[data-child-mission-toggle]");
    if (missionButton) {
      const item = data.childMissions.find(
        entry => entry.id === missionButton.dataset.childMissionToggle
      );
      if (item) {
        item.done = !item.done;
        save();
      }
    }
  });

  // AFFICHAGE : MAISON
  function renderHouse() {
    const equipmentList = document.getElementById("houseEquipmentList");
    const maintenanceList = document.getElementById("houseMaintenanceList");

    document.getElementById("houseEquipmentCount").textContent =
      data.houseEquipment.length;

    document.getElementById("houseMaintenanceCount").textContent =
      data.houseMaintenance.filter(item => !item.done).length;

    equipmentList.innerHTML = data.houseEquipment.length
      ? data.houseEquipment.map(item => `
          <div class="item-row">
            <div class="item-main">
              <strong>${escapeHTML(item.name)}</strong>
              <small>${item.date ? "Acheté le " + formatDate(item.date) : "Date non renseignée"}</small>
            </div>
            <button class="delete-button" data-delete="houseEquipment" data-id="${escapeHTML(item.id)}" aria-label="Supprimer">×</button>
          </div>
        `).join("")
      : '<p class="empty-state">Aucun équipement enregistré pour le moment.</p>';

    maintenanceList.innerHTML = data.houseMaintenance.length
      ? data.houseMaintenance.map(item => `
          <div class="item-row ${item.done ? "done" : ""}">
            <button class="check-button ${item.done ? "checked" : ""}" data-house-toggle="${escapeHTML(item.id)}" aria-label="Changer le statut">${item.done ? "✓" : ""}</button>
            <div class="item-main">
              <strong>${escapeHTML(item.title)}</strong>
              <small>${escapeHTML(item.type)}${item.date ? " · " + formatDate(item.date) : " · Sans date"}</small>
            </div>
            <button class="delete-button" data-delete="houseMaintenance" data-id="${escapeHTML(item.id)}" aria-label="Supprimer">×</button>
          </div>
        `).join("")
      : '<p class="empty-state">Aucun entretien ou travaux programmés.</p>';
  }

  // AFFICHAGE : BLOC-NOTES
  function renderFamilyNotes() {
    const container = document.getElementById("familyNotesList");

    container.innerHTML = data.familyNotes.length
      ? data.familyNotes.map(item => `
          <div class="item-row">
            <div class="item-main">
              <strong>${escapeHTML(item.title)}</strong>
              <small>${escapeHTML(item.category)} · ${formatDate(item.date)}</small>
              <p class="family-note-content">${escapeHTML(item.content).replace(/\n/g, "<br>")}</p>
            </div>
            <button class="delete-button" data-delete="familyNotes" data-id="${escapeHTML(item.id)}" aria-label="Supprimer">×</button>
          </div>
        `).join("")
      : '<p class="empty-state">Aucune note familiale pour le moment.</p>';
  }

  // AFFICHAGE : VÉHICULES
  function renderVehicles() {
    const vehiclesList = document.getElementById("vehiclesList");
    const maintenanceList = document.getElementById("vehicleMaintenanceList");
    const vehicleSelect = document.getElementById("vehicleMaintenanceVehicle");

    vehiclesList.innerHTML = data.vehicles.length
      ? data.vehicles.map(item => `
          <div class="item-row">
            <div class="item-main">
              <strong>${escapeHTML(item.name)}</strong>
              <small>${item.plate ? "Immatriculation : " + escapeHTML(item.plate) + " · " : ""}${item.mileage ? escapeHTML(item.mileage) + " km" : "Kilométrage non renseigné"}</small>
            </div>
            <button class="delete-button" data-delete="vehicles" data-id="${escapeHTML(item.id)}" aria-label="Supprimer">×</button>
          </div>
        `).join("")
      : '<p class="empty-state">Ajoutez votre premier véhicule pour commencer le suivi.</p>';

    const previousValue = vehicleSelect.value;
    vehicleSelect.innerHTML = '<option value="">Choisir un véhicule</option>' +
      data.vehicles.map(item => `
        <option value="${escapeHTML(item.id)}">${escapeHTML(item.name)}</option>
      `).join("");

    if (data.vehicles.some(item => item.id === previousValue)) {
      vehicleSelect.value = previousValue;
    }

    maintenanceList.innerHTML = data.vehicleMaintenance.length
      ? data.vehicleMaintenance.map(item => {
          const vehicle = data.vehicles.find(car => car.id === item.vehicleId);
          return `
            <div class="item-row ${item.done ? "done" : ""}">
              <button class="check-button ${item.done ? "checked" : ""}" data-vehicle-toggle="${escapeHTML(item.id)}" aria-label="Changer le statut">${item.done ? "✓" : ""}</button>
              <div class="item-main">
                <strong>${escapeHTML(item.title)}</strong>
                <small>${vehicle ? escapeHTML(vehicle.name) : "Véhicule supprimé"}${item.date ? " · " + formatDate(item.date) : ""}${item.mileage ? " · " + escapeHTML(item.mileage) + " km" : ""}</small>
              </div>
              <button class="delete-button" data-delete="vehicleMaintenance" data-id="${escapeHTML(item.id)}" aria-label="Supprimer">×</button>
            </div>
          `;
        }).join("")
      : '<p class="empty-state">Aucune échéance enregistrée.</p>';
  }

  // AFFICHAGE : ESPACE ENFANTS

  // Espace enfants : les filtres sont locaux et ne modifient aucune donnée.
  let childFilter = "Tous";
  let childActiveTab = "School";
  function childMatches(item) {
    return !!item&&(childFilter==="Tous"||item.person===childFilter||item.person==="Les deux");
  }
  function childFormDefaults() {
    if(childFilter==="Tous") return;
    ["schoolLessonPerson","schoolHomeworkPerson","childMissionPerson","childGoalPerson"].forEach(id=>{
      const select=fs(id);if(select)select.value=childFilter;
    });
  }
  function childCloseEditor(form) {
    if(!form)return;
    const editor=form.closest(".children-editor");
    if(!editor)return;
    editor.hidden=true;
    const button=document.querySelector('[data-child-form="'+editor.id+'"]');
    if(button)button.setAttribute("aria-expanded","false");
  }
  function renderChildNavigation() {
    const page=fs("page-children");if(!page)return;
    page.querySelectorAll("[data-child-person]").forEach(button=>{
      const selected=button.dataset.childPerson===childFilter;
      button.classList.toggle("selected",selected);button.setAttribute("aria-pressed",selected?"true":"false");
    });
    page.querySelectorAll("[data-child-tab]").forEach(button=>{
      const selected=button.dataset.childTab===childActiveTab;
      button.classList.toggle("selected",selected);button.setAttribute("aria-selected",selected?"true":"false");
      const panel=fs("childPanel"+button.dataset.childTab);if(panel)panel.hidden=!selected;
    });
    const counts={
      childSchoolCount:schoolItems("schoolLessons").filter(item=>childMatches(item)&&!item.paused).length,
      childHomeworkCount:schoolItems("schoolHomework").filter(item=>childMatches(item)&&!item.done).length,
      childMissionCount:(data.childMissions||[]).filter(item=>childMatches(item)&&!item.done).length,
      childRewardCount:(data.childGoals||[]).filter(childMatches).length
    };
    Object.keys(counts).forEach(id=>{const el=fs(id);if(el)el.textContent=String(counts[id]);});
  }
  function childRewardProgress(person,earned,target) {
    const total=Number(target)||1,points=Number(earned)||0,percent=Math.max(0,Math.min(100,Math.round(100*points/total)));
    return '<div class="child-reward-progress"><small>'+escapeHTML(person)+' · '+points+' / '+total+' pts'+(percent===100?' · Objectif atteint':'')+'</small><div class="child-reward-track" role="progressbar" aria-valuenow="'+percent+'" aria-valuemin="0" aria-valuemax="100" aria-label="'+escapeHTML("Progression "+person)+'"><span style="width:'+percent+'%"></span></div></div>';
  }
  function initializeChildrenTabs() {
    const page=fs("page-children");if(!page)return;
    page.addEventListener("click",event=>{
      const profile=event.target.closest("[data-child-person]");
      if(profile && ["Tous","Emma","Jade"].indexOf(profile.dataset.childPerson)!==-1) {
        childFilter=profile.dataset.childPerson;childFormDefaults();renderChildren();renderSchool();refreshFamilyAvatars();return;
      }
      const tab=event.target.closest("[data-child-tab]");
      if(tab && ["School","Homework","Missions","Rewards"].indexOf(tab.dataset.childTab)!==-1) {
        childActiveTab=tab.dataset.childTab;renderChildNavigation();return;
      }
      const button=event.target.closest("[data-child-form]");if(!button)return;
      const editor=fs(button.dataset.childForm);if(!editor)return;
      editor.hidden=!editor.hidden;
      button.setAttribute("aria-expanded",editor.hidden?"false":"true");
      if(!editor.hidden){childFormDefaults();const field=editor.querySelector("input");if(field)field.focus();}
    });
  }

  function renderChildren() {
    const missionsList = document.getElementById("childMissionsList");
    const goalsList = document.getElementById("childGoalsList");

    const pointsFor = person => data.childMissions
      .filter(item => item.done && (item.person === person || item.person === "Les deux"))
      .reduce((sum, item) => sum + Number(item.points || 0), 0);

    document.getElementById("emmaPoints").textContent = pointsFor("Emma");
    document.getElementById("jadePoints").textContent = pointsFor("Jade");

    const missions = data.childMissions.filter(childMatches).sort((a,b)=>Number(!!a.done)-Number(!!b.done));
    const goals = data.childGoals.filter(childMatches);
    renderChildNavigation();
    missionsList.innerHTML = missions.length
      ? missions.map(item => `
          <div class="item-row ${item.done ? "done" : ""}">
            <button class="check-button ${item.done ? "checked" : ""}" data-child-mission-toggle="${escapeHTML(item.id)}" aria-label="Valider la mission">${item.done ? "✓" : ""}</button>
            <div class="item-main">
              <strong>${escapeHTML(item.title)}</strong>
              <small>${escapeHTML(item.person)} · ${escapeHTML(String(item.points))} point${Number(item.points) > 1 ? "s" : ""}${item.date ? " · " + formatDate(item.date) : ""}</small>
            </div>
            ${item.person==="Les deux"?fsAvatarMarkup("Emma",true)+fsAvatarMarkup("Jade",true):fsAvatarMarkup(item.person,true)}
            <button class="delete-button" data-delete="childMissions" data-id="${escapeHTML(item.id)}" aria-label="Supprimer">×</button>
          </div>
        `).join("")
      : '<p class="empty-state">Aucune mission pour le moment. Ajoutez-en une !</p>';

    goalsList.innerHTML = goals.length
      ? goals.map(item => `
          <div class="item-row">
            <div class="item-main">
              <strong>${escapeHTML(item.title)}</strong>
              <small>${escapeHTML(item.person)} · Objectif : ${escapeHTML(String(item.points))} points</small>
              ${item.person==="Les deux"?["Emma","Jade"].map(person=>childRewardProgress(person,pointsFor(person),item.points)).join(""):childRewardProgress(item.person,pointsFor(item.person),item.points)}
            </div>
            ${item.person==="Les deux"?fsAvatarMarkup("Emma",true)+fsAvatarMarkup("Jade",true):fsAvatarMarkup(item.person,true)}
            <button class="delete-button" data-delete="childGoals" data-id="${escapeHTML(item.id)}" aria-label="Supprimer">×</button>
          </div>
        `).join("")
      : '<p class="empty-state">Aucun objectif défini pour le moment.</p>';
  }

  // ==========================================
  // BUDGET
  // ==========================================

  document.getElementById("budgetForm").addEventListener("submit", event => {
    event.preventDefault();

    const label = document.getElementById("budgetLabel").value.trim();
    const amount = Number(document.getElementById("budgetAmount").value);

    if (!label || !Number.isFinite(amount) || amount <= 0) return;

    data.expenses.push({
      id: makeId(),
      label,
      amount,
      date: localDateISO(new Date())
    });

    event.target.reset();
    save();
  });

  // ==========================================
  // PLANNING VISUEL DE LA PAGE D'ACCUEIL
  // ==========================================

  function renderPlanning() {
    const daysContainer = document.getElementById("planningDays");
    const timeline = document.getElementById("planningTimeline");

    if (!daysContainer || !timeline) return;

    const todayDate = new Date();
    const todayISO = localDateISO(todayDate);
    const selected = new Date(selectedPlanningDate + "T12:00:00");

    document.getElementById("planningSelectedWeekday").textContent =
      selectedPlanningDate === todayISO
        ? "Aujourd'hui"
        : new Intl.DateTimeFormat("fr-FR", {
            weekday: "long"
          }).format(selected);

    document.getElementById("planningSelectedDate").textContent =
      new Intl.DateTimeFormat("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric"
      }).format(selected);

    const dayEvents = getEventsBetween(
      selectedPlanningDate,
      selectedPlanningDate
    ).sort((a, b) => {
      if (a.allDay && !b.allDay) return -1;
      if (!a.allDay && b.allDay) return 1;

      return String(a.startTime || "")
        .localeCompare(String(b.startTime || ""));
    });

    document.getElementById("planningDayCount").textContent =
      dayEvents.length +
      (dayEvents.length > 1 ? " activités" : " activité");

    daysContainer.innerHTML = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(todayDate);
      day.setDate(todayDate.getDate() + index);

      const iso = localDateISO(day);
      const active = iso === selectedPlanningDate;
      const isToday = iso === todayISO;

      return `
        <button type="button"
          class="planning-day ${active ? "active" : ""} ${isToday ? "today" : ""}"
          data-planning-date="${iso}"
          aria-pressed="${active}">

          <span>
            ${isToday ? "Aujourd'hui" :
              new Intl.DateTimeFormat("fr-FR", {
                weekday: "short"
              }).format(day)}
          </span>

          <strong>${day.getDate()}</strong>

          <small>
            ${new Intl.DateTimeFormat("fr-FR", {
              month: "short"
            }).format(day)}
          </small>
        </button>
      `;
    }).join("");

    timeline.innerHTML = dayEvents.length
      ? dayEvents.map(item => {
          const time = item.allDay
            ? "Journée"
            : (item.startTime || "Horaire libre") +
              (item.endTime ? " – " + item.endTime : "");

          const meta = [
            item.person || "Famille",
            item.location || ""
          ]
            .filter(Boolean)
            .map(escapeHTML)
            .join(" · ");

          return `
            <article class="planning-event ${item.allDay ? "all-day" : ""}">
              <div class="planning-event-time">
                ${escapeHTML(time)}
              </div>

              <div class="planning-event-line"></div>

              <div class="planning-event-card">
                <strong class="planning-event-title">
                  ${escapeHTML(item.title)}
                </strong>

                <div class="planning-event-meta">
                  ${meta || "Famille"}
                </div>

                ${item.notes
                  ? `<p class="planning-event-notes">${escapeHTML(item.notes)}</p>`
                  : ""}
              </div>
            </article>
          `;
        }).join("")
      : `
        <div class="planning-empty">
          Rien de prévu pour cette journée.<br>
          Profitez-en pour passer du temps ensemble !
        </div>
      `;
  }

  document.getElementById("planningDays").addEventListener("click", event => {
    const button = event.target.closest("[data-planning-date]");

    if (!button) return;

    selectedPlanningDate = button.dataset.planningDate;

    renderPlanning();
  });

  // ==========================================
  // AFFICHAGE DES TÂCHES
  // ==========================================

  function renderTasks() {
  const pending = pendingWithRoutines(localDateISO(new Date()))
  .sort((a, b) => {
    const priorityOrder = { high: 0, normal: 1, low: 2 };

    const priorityDifference =
      (priorityOrder[a.priority] == null ? 1 : priorityOrder[a.priority]) -
      (priorityOrder[b.priority] == null ? 1 : priorityOrder[b.priority]);

    if (priorityDifference !== 0) return priorityDifference;

    if (a.date && b.date) return a.date.localeCompare(b.date);
    if (a.date) return -1;
    if (b.date) return 1;

    return (a.createdAt || 0) - (b.createdAt || 0);
  });
  const taskCount = document.getElementById("taskCount");
  const tasksList = document.getElementById("tasksList");
  const homeTasks = document.getElementById("homeTasks");

  const priorityLabels = {
    low: "Priorité basse",
    normal: "Priorité normale",
    high: "Urgente"
  };

  function getTaskDetails(item) {
    const details = [item.person || "Famille"];

    if (item.date) {
      const today = localDateISO(new Date());
      const dateLabel = formatDate(item.date);

      details.push(
        item.date < today && !item.done
          ? "En retard · " + dateLabel
          : "Échéance : " + dateLabel
      );
    }

    details.push(item.schoolHomework ? "Devoir" : item.routine ? "↻ " + (routineLabels[item.frequency] || "Routine") :
      priorityLabels[item.priority] || "Priorité normale"
    );

    return details.map(escapeHTML).join(" · ");
  }

  if (taskCount) {
    taskCount.textContent = pending.length;
  }

  if (tasksList) {
    tasksList.innerHTML = data.tasks.length
      ? data.tasks.map(item => `
        <div class="item-row ${item.done ? "done" : ""}">
          <button type="button"
            class="check-button ${item.done ? "checked" : ""}"
            data-task-toggle="${escapeHTML(item.id)}"
            aria-label="Changer le statut">${item.done ? "✓" : ""}</button>

          <div class="item-main">
            <strong>${escapeHTML(item.title)}</strong>
            <small>${getTaskDetails(item)}</small>
          </div>
          ${fsAvatarMarkup(item.person,true)}

          <button type="button"
            class="delete-button"
            data-delete="tasks"
            data-id="${escapeHTML(item.id)}"
            aria-label="Supprimer">×</button>
        </div>
      `).join("")
      : '<p class="empty-state">Aucune tâche enregistrée.</p>';
  }

  if (homeTasks) {
    homeTasks.innerHTML = pending.length
      ? pending.slice(0, 4).map(item => `
        <div class="compact-item">
          <span class="compact-dot"></span>
          <div>
            <strong>${escapeHTML(item.title)}</strong>
            <small>${getTaskDetails(item)}</small>
          </div>
        </div>
      `).join("")
      : '<p class="empty-state">Aucune tâche pour le moment.</p>';
  }
}

  // ==========================================
  // AFFICHAGE DU CALENDRIER
  // ==========================================

  function renderEvents() {
    const sorted = [...data.events].sort((a, b) =>
      String(a.date).localeCompare(String(b.date))
    );

    document.getElementById("eventCount").textContent = sorted.length;

    const todayISO = localDateISO(new Date());

    const future = new Date();
    future.setDate(future.getDate() + 90);

    const upcoming = getEventsBetween(
      todayISO,
      localDateISO(future)
    ).sort((a, b) =>
      String(a.occurrenceDate).localeCompare(
        String(b.occurrenceDate)
      ) ||
      String(a.startTime || "").localeCompare(
        String(b.startTime || "")
      )
    );

    document.getElementById("homeEvents").innerHTML = upcoming.length
      ? upcoming.slice(0, 4).map(item => `
        <div class="compact-item">
          <span class="compact-dot"></span>
          <div>
            <strong>${escapeHTML(item.title)}</strong>
            <small>
              ${formatDate(item.occurrenceDate)} ·
              ${escapeHTML(item.person || "Famille")}
            </small>
          </div>
        </div>
      `).join("")
      : '<p class="empty-state">Aucun rendez-vous à venir.</p>';

    document.getElementById("eventsList").innerHTML = sorted.length
      ? sorted.map(item => {
          const recurrenceLabels = {
            daily: "Tous les jours",
            weekly: "Toutes les semaines",
            biweekly: "Toutes les 2 semaines",
            monthly: "Tous les mois"
          };

          const recurrenceLabel =
            recurrenceLabels[item.recurrence] || "";

          return `
            <div class="item-row">
              <div class="item-main">
                <strong>${escapeHTML(item.title)}</strong>
                <small>
                  ${formatDate(item.date)} ·
                  ${escapeHTML(item.person || "Famille")}
                  ${item.allDay ? " · Toute la journée" :
                    item.startTime ? " · " + escapeHTML(item.startTime) +
                    (item.endTime ? "–" + escapeHTML(item.endTime) : "") : ""}
                  ${item.location ? " · " + escapeHTML(item.location) : ""}
                  ${recurrenceLabel ? " · 🔁 " + recurrenceLabel : ""}
                  ${item.recurrenceEnd
                    ? " · Jusqu'au " + formatDate(item.recurrenceEnd)
                    : ""}
                </small>
              </div>

              ${fsAvatarMarkup(item.person,true)}
              <div class="event-actions">
  <button type="button" class="edit-button"
    data-edit-event="${escapeHTML(item.id)}">
    Modifier
  </button>

  <button class="delete-button"
    data-delete="events"
    data-id="${escapeHTML(item.id)}"
    aria-label="Supprimer">×</button>
</div>
          </div>
          `;
        }).join("")
      : '<p class="empty-state">Aucun rendez-vous enregistré.</p>';
  }
  // ==========================================
  // PRIORITÉS DU JOUR
  // ==========================================
  function renderDailyPriorities() {
    const eventsContainer = document.getElementById("todayPriorityEvents");
    const tasksContainer = document.getElementById("todayPriorityTasks");
    const footer = document.getElementById("priorityFooter");
    if (!eventsContainer || !tasksContainer || !footer) return;
    renderHomePersonBar();
    try {renderHomeReminders();} catch(error) {console.error('Rappels :',error);}
    const todayISO = localDateISO(new Date());
    const todayEvents = getEventsBetween(todayISO, todayISO)
      .filter(homePersonMatches)
      .sort((a, b) => {
        if (a.allDay && !b.allDay) return -1;
        if (!a.allDay && b.allDay) return 1;
        return String(a.startTime || "")
          .localeCompare(String(b.startTime || ""));
      });
    const pendingTasks = pendingWithRoutines(todayISO)
  .filter(homePersonMatches)
  .sort((a, b) => {
    const priorityOrder = { high: 0, normal: 1, low: 2 };

    const difference =
      (priorityOrder[a.priority] == null ? 1 : priorityOrder[a.priority]) -
      (priorityOrder[b.priority] == null ? 1 : priorityOrder[b.priority]);

    if (difference !== 0) return difference;
    if (a.date && b.date) return a.date.localeCompare(b.date);
    if (a.date) return -1;
    if (b.date) return 1;

    return (a.createdAt || 0) - (b.createdAt || 0);
  });
    const counts = {homeDailyEventsCount:todayEvents.length, homePendingTasksCount:pendingTasks.length, homeOverdueCount:pendingTasks.filter(item => item.date && item.date < todayISO).length};
    Object.keys(counts).forEach(id => { const element = document.getElementById(id); if (element) element.textContent = counts[id]; });
    // Rendez-vous du jour
    eventsContainer.innerHTML = todayEvents.length
      ? todayEvents.map(item => {
          const time = item.allDay
            ? "Toute la journée"
            : item.startTime || "Horaire libre";
          const details = [
            item.person || "Famille",
            item.location || ""
          ].filter(Boolean).map(escapeHTML).join(" · ");
          return `
            <div class="priority-entry">
              <span class="priority-entry-time">
                ${escapeHTML(time)}
              </span>
              <div class="priority-entry-content">
                <strong>${escapeHTML(item.title)}</strong>
                <small>${details}</small>
              </div>
              ${fsAvatarMarkup(item.person,true)}
            </div>
          `;
        }).join("")
      : '<p class="empty-state">Aucun rendez-vous aujourd’hui.</p>';
    // Tâches à terminer
    tasksContainer.innerHTML = pendingTasks.length
      ? pendingTasks.slice(0, 5).map(item => `
          <div class="priority-entry">
            <span class="priority-entry-time">${item.schoolHomework ? "Devoir" : item.routine ? "↻ Routine" : "À faire"}</span>
            <div class="priority-entry-content">
              <strong>${escapeHTML(item.title)}</strong>
              <small>${escapeHTML(item.person || "Famille")}</small>
            </div>
            ${fsAvatarMarkup(item.person,true)}
          </div>
        `).join("") +
        (pendingTasks.length > 5
          ? `<p class="empty-state">+ ${pendingTasks.length - 5} autres tâches</p>`
          : "")
      : '<p class="empty-state">Toutes les tâches sont terminées ! 🎉</p>';
    // Message dynamique
    footer.className = "priority-footer";
    if (todayEvents.length === 0 && pendingTasks.length === 0) {
      footer.textContent = "Une journée libre. Profitez-en pour vous retrouver ❤️";
      footer.classList.add("all-done");
    } else if (pendingTasks.length === 0) {
      footer.textContent = "Toutes les tâches sont terminées. Il ne reste que les rendez-vous !";
      footer.classList.add("all-done");
    } else if (todayEvents.length === 0) {
      footer.textContent = "Pas de rendez-vous aujourd’hui. Voici les tâches à garder en tête.";
    } else if (todayEvents.length >= 4 || pendingTasks.length >= 5) {
      footer.textContent = "Une journée bien remplie. Pensez à prendre un peu de temps pour vous !";
      footer.classList.add("busy");
    } else {
      footer.textContent = "Chaque petit pas compte. Organisez votre journée tranquillement.";
    }
  }
  // ==========================================
  // AFFICHAGE DES COURSES
  // ==========================================

  
function renderShopping() {
  const shoppingCount = document.getElementById("shoppingCount");
  const shoppingList = document.getElementById("shoppingList");

  const pending = data.shopping.filter(item => !item.done);
  const completed = data.shopping.filter(item => item.done);

  if (shoppingCount) {
    shoppingCount.textContent = pending.length;
  }

  if (!shoppingList) return;

  function renderItems(items) {
    return items.map(item => `
      <div class="item-row ${item.done ? "done" : ""}">
        <button type="button"
          class="check-button ${item.done ? "checked" : ""}"
          data-shopping-toggle="${escapeHTML(item.id)}"
          aria-label="Changer le statut">
          ${item.done ? "✓" : ""}
        </button>

        <div class="item-main">
          <strong>${escapeHTML(item.title)}</strong>
        </div>

        <button type="button"
          class="delete-button"
          data-delete="shopping"
          data-id="${escapeHTML(item.id)}"
          aria-label="Supprimer">×</button>
      </div>
    `).join("");
  }

  shoppingList.innerHTML = `
    <div class="shopping-group">
      <h3>À acheter (${pending.length})</h3>

      ${pending.length
        ? renderItems(pending)
        : '<p class="empty-state">Tout est acheté !</p>'}
    </div>

    ${completed.length ? `
      <div class="shopping-group">
        <h3>Déjà achetés (${completed.length})</h3>
        ${renderItems(completed)}
      </div>
    ` : ""}
  `;
  const shoppingNoteInput = document.getElementById("shoppingNote");

if (shoppingNoteInput && document.activeElement !== shoppingNoteInput) {
  shoppingNoteInput.value = data.shoppingNote || "";
}
}

  // ==========================================
  // AFFICHAGE DU BUDGET
  // ==========================================

  function renderBudget() {
    const total = data.expenses.reduce((sum, item) =>
      sum + Number(item.amount || 0), 0
    );

    const now = new Date();
    const currentMonth = localDateISO(now).slice(0, 7);

    const monthlyTotal = data.expenses
      .filter(item => item.date && item.date.slice(0, 7) === currentMonth)
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const currency = new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 2
    });

    document.getElementById("budgetTotal").textContent =
      currency.format(total);

    const monthlyElement = document.getElementById("monthlyExpenseTotal");

    if (monthlyElement) {
      monthlyElement.textContent = currency.format(monthlyTotal);
    }

    document.getElementById("budgetList").innerHTML = data.expenses.length
      ? data.expenses.map(item => `
        <div class="item-row">
          <div class="item-main">
            <strong>${escapeHTML(item.label)}</strong>
            <small>${item.date ? formatDate(item.date) : "Date non renseignée"}</small>
          </div>

          <strong>${currency.format(Number(item.amount || 0))}</strong>

          <button class="delete-button"
            data-delete="expenses"
            data-id="${escapeHTML(item.id)}"
            aria-label="Supprimer">×</button>
        </div>
      `).join("")
      : '<p class="empty-state">Aucune dépense saisie.</p>';
  }

  // ==========================================
  // ACTIONS SUR LES LISTES
  // ==========================================

  document.addEventListener("click", event => {
    const taskButton = event.target.closest("[data-task-toggle]");

    if (taskButton) {
      const item = data.tasks.find(task =>
        task.id === taskButton.dataset.taskToggle
      );

      if (item) {
        item.done = !item.done;
        save();
      }

      return;
    }

    const shoppingButton = event.target.closest("[data-shopping-toggle]");

    if (shoppingButton) {
      const item = data.shopping.find(product =>
        product.id === shoppingButton.dataset.shoppingToggle
      );

      if (item) {
        item.done = !item.done;
        save();
      }

      return;
    }

    const deleteButton = event.target.closest("[data-delete]");

    if (deleteButton) {
      const collection = deleteButton.dataset.delete;
      const id = deleteButton.dataset.id;

      if (Array.isArray(data[collection])) {
        data[collection] = data[collection].filter(item => item.id !== id);
        save();
      }
    }
  });

  // ==========================================
  // RÉSUMÉ HEBDOMADAIRE DU TABLEAU DE BORD
  // ==========================================

  function renderDashboardSummary() {
    const today = new Date();
    const monday = new Date(today);
    const day = monday.getDay();

    monday.setDate(monday.getDate() - (day === 0 ? 6 : day - 1));
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    const mondayISO = localDateISO(monday);
    const sundayISO = localDateISO(sunday);

    const weekEvents = getEventsBetween(
      mondayISO,
      sundayISO
    ).length;

    const pendingTasks = pendingWithRoutines(localDateISO(today)).length;
    const pendingShopping = data.shopping.filter(item => !item.done).length;

    const currentMonth = localDateISO(today).slice(0, 7);

    const monthlyTotal = data.expenses
      .filter(item => item.date && item.date.slice(0, 7) === currentMonth)
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const currency = new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0
    });

    document.getElementById("weekTaskCount").textContent = pendingTasks;
    document.getElementById("weekEventCount").textContent = weekEvents;
    document.getElementById("weekShoppingCount").textContent = pendingShopping;
    document.getElementById("weekExpenseTotal").textContent =
      currency.format(monthlyTotal);
  }

  // ==========================================
  // AFFICHAGE GLOBAL
  // ==========================================

  
  
  function renderDogProfile() {
  const form = document.getElementById("dogProfileForm");
  if (!form) return;

  const profile = data.dogProfile || {};

  const fields = {
    dogName: "name",
    dogBreed: "breed",
    dogSex: "sex",
    dogBirthDate: "birthDate",
    dogWeight: "weight",
    dogVet: "vet",
    dogVetPhone: "vetPhone",
    dogFood: "food",
    dogNotes: "notes"
  };

  Object.entries(fields).forEach(([elementId, property]) => {
    const input = document.getElementById(elementId);
    if (input && document.activeElement !== input) {
      input.value = profile[property] || "";
    }
  });

  const panel = form.closest(".dog-profile-panel");
  const summary = panel && panel.querySelector(".dog-profile-summary");

  if (summary) {
    const name = summary.querySelector("strong");
    const details = summary.querySelector("p");

    if (name) name.textContent = profile.name || "Vaïko";
    if (details) {
      details.textContent =
        (profile.breed || "Race non renseignée") +
        " · " + (profile.sex || "Sexe non renseigné");
    }
  }
}

function initializeDogProfileForm() {
  const form = document.getElementById("dogProfileForm");
  if (!form || form.dataset.initialized === "true") return;

  form.dataset.initialized = "true";

  form.addEventListener("submit", event => {
    event.preventDefault();

    data.dogProfile = {
      name: document.getElementById("dogName").value.trim(),
      breed: document.getElementById("dogBreed").value.trim(),
      sex: document.getElementById("dogSex").value,
      birthDate: document.getElementById("dogBirthDate").value,
      weight: document.getElementById("dogWeight").value,
      vet: document.getElementById("dogVet").value.trim(),
      vetPhone: document.getElementById("dogVetPhone").value.trim(),
      food: document.getElementById("dogFood").value.trim(),
      notes: document.getElementById("dogNotes").value.trim()
    };

    save();

    const message = document.getElementById("dogProfileMessage");
    if (message) {
      message.textContent = "La fiche de Vaïko a bien été enregistrée.";
      message.className = "notice success";
    }
  });
}
// ==========================================
// NAVIGATION DES FICHES FAMILIALES
// ==========================================

function initializeFamilyProfiles() {
  const familyGrid = document.querySelector(".family-grid");

  if (!familyGrid || familyGrid.dataset.initialized === "true") {
    return;
  }

  familyGrid.dataset.initialized = "true";

  familyGrid.addEventListener("click", event => {
    const card = event.target.closest("[data-family-profile]");

    if (!card) return;

    const profileName = card.dataset.familyProfile;
    const profile = document.getElementById("profile-" + profileName);

    if (!profile) return;

    document.querySelectorAll(".family-profile-panel").forEach(panel => {
      panel.hidden = true;
    });

    profile.hidden = false;

    profile.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  });
}
function renderAssistantMarkdown(content) {
  const escapeHtml = text => String(text).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

  const inline = text => escapeHtml(text)
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/`(.*?)`/g, "<code>$1</code>");

  const lines = String(content).split("\n");
  let html = "";
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();

    if (!line) {
      i++;
      continue;
    }

    if (
      line.startsWith("|") &&
      i + 1 < lines.length &&
      /^\|?[\s:|-]+\|?$/.test(lines[i + 1].trim())
    ) {
      const headers = line.split("|").slice(1, -1);
      i += 2;

      html += '<div class="assistant-table-wrap"><table><thead><tr>';
      headers.forEach(cell => html += "<th>" + inline(cell.trim()) + "</th>");
      html += "</tr></thead><tbody>";

      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = lines[i].trim().split("|").slice(1, -1);
        html += "<tr>";
        cells.forEach(cell => html += "<td>" + inline(cell.trim()) + "</td>");
        html += "</tr>";
        i++;
      }

      html += "</tbody></table></div>";
      continue;
    }

    if (line.startsWith("### ")) {
      html += "<h4>" + inline(line.slice(4)) + "</h4>";
    } else if (line.startsWith("## ")) {
      html += "<h3>" + inline(line.slice(3)) + "</h3>";
    } else if (line.startsWith("# ")) {
      html += "<h3>" + inline(line.slice(2)) + "</h3>";
    } else if (/^[-*]\s/.test(line)) {
      html += "<p>• " + inline(line.slice(2)) + "</p>";
    } else {
      html += "<p>" + inline(line) + "</p>";
    }

    i++;
  }

  return html;
}
function initializeFamilyAssistant() {
  const form = document.getElementById("familyAssistantForm");
  if (!form || form.dataset.initialized === "true") return;

  form.dataset.initialized = "true";

  const input = document.getElementById("familyAssistantInput");
  const messages = document.getElementById("familyAssistantMessages");
  const button = document.getElementById("familyAssistantSend");
  const status = document.getElementById("familyAssistantStatus");
  const history = [];

  function addMessage(content, role) {
  const message = document.createElement("div");
  message.className = "assistant-message " + role;

  if (role === "assistant") {
    message.innerHTML = renderAssistantMarkdown(content);
  } else {
    message.textContent = content;
  }

  messages.appendChild(message);
  messages.scrollTop = messages.scrollHeight;
}

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const question = input.value.trim();
    if (!question || !currentUser || button.disabled) return;

    const previous = history.slice(-8).map(item =>
      (item.role === "user" ? "Utilisateur : " : "Assistant : ") + item.content
    ).join("\n");

    const fullQuestion = previous
      ? previous + "\nUtilisateur : " + question
      : question;

    addMessage(question, "user");
    button.disabled = true;
    status.textContent = "L'assistant réfléchit…";

    try {
      const token = await currentUser.getIdToken();

      const response = await fetch(
        "https://family-hub-api.pasquet-gregory.workers.dev/assistant",
        {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + token,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ question: fullQuestion })
        }
      );

      const raw = await response.text();
      let result;

      try {
        result = JSON.parse(raw);
      } catch (parseError) {
        result = { error: raw };
      }

      if (!response.ok) {
        throw new Error(result.error || "Erreur de connexion à l'assistant.");
      }

      const answer = (result.choices && result.choices[0] && result.choices[0].message && result.choices[0].message.content)
        || result.error
        || "Je n'ai pas reçu de réponse exploitable.";

      addMessage(answer, "assistant");
      history.push(
        { role: "user", content: question },
        { role: "assistant", content: answer }
      );

      input.value = "";
      status.textContent = "Réponse reçue. Vos actions restent soumises à validation.";
    } catch (error) {
      addMessage("Je n'ai pas pu répondre : " + error.message, "assistant");
      status.textContent = "Vérifiez votre connexion et réessayez.";
    } finally {
      button.disabled = false;
    }
  });
}

  // ÉCRAN FAMILIAL — mode d'affichage local, sans changement de compte.
  const fs = id => document.getElementById(id);
  const familyScreenKey = "familyHub_screenMode_v1";
  let fsBusy = false;
  let fsDay = "";
  let fsActive = false;
  let fsSelectedDate = "";
  let fsFilterPerson = "Tous";
  let fsRecognition = null;
  const fsPreferencesKey = "familyHub_screenPreferences_v1";
  let fsPreferences = fsLoadPreferences();


  function fsDefaultPreferences() {
    return {theme:"light",textSize:"normal",weather:true,children:true,note:true,reminders:true};
  }

  function fsLoadPreferences() {
    const defaults = fsDefaultPreferences();
    try {
      const stored = JSON.parse(localStorage.getItem("familyHub_screenPreferences_v1") || "null");
      if (!stored || typeof stored !== "object") return defaults;
      return {
        theme:["light","dark","auto"].indexOf(stored.theme) >= 0 ? stored.theme : defaults.theme,
        textSize:stored.textSize === "large" ? "large" : "normal",
        weather:stored.weather !== false,children:stored.children !== false,note:stored.note !== false,reminders:stored.reminders !== false
      };
    } catch (error) { return defaults; }
  }

  function fsApplyTheme() {
    const screen = fs("familyScreen");
    if (!screen) return;
    const hour = new Date().getHours();
    const theme = fsPreferences.theme === "auto" ? (hour >= 20 || hour < 7 ? "dark" : "light") : fsPreferences.theme;
    if (screen.getAttribute("data-fs-theme") !== theme) screen.setAttribute("data-fs-theme",theme);
    screen.setAttribute("data-fs-text",fsPreferences.textSize);
  }

  function fsApplyPreferences() {
    fsApplyTheme();
    if (fs("fsWeather")) fs("fsWeather").hidden = !fsPreferences.weather;
    if (fs("fsNoteCard")) fs("fsNoteCard").hidden = !fsPreferences.note;
    if (fs("fsReminderCard")) fs("fsReminderCard").hidden = !fsPreferences.reminders;
    fsRenderPeople();
  }

  function fsWritePreferences() {
    try { localStorage.setItem(fsPreferencesKey,JSON.stringify(fsPreferences)); } catch (error) {}
    fsApplyPreferences();
    renderFamilyScreen();
  }

  function fsFillPreferences() {
    fs("fsTheme").value = fsPreferences.theme;
    fs("fsTextSize").value = fsPreferences.textSize;
    fs("fsShowWeather").checked = fsPreferences.weather;
    fs("fsShowChildren").checked = fsPreferences.children;
    fs("fsShowNote").checked = fsPreferences.note;
    if(fs("fsShowReminders")) fs("fsShowReminders").checked=fsPreferences.reminders;
  }

  function fsInitializePreferences() {
    const button = fs("fsSettingsButton");
    if (!button) return;
    const panel = fs("fsSettingsPanel");
    button.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded",panel.hidden ? "false" : "true");
      if (!panel.hidden) {
        fsFillPreferences();
        if (fs("fsVoicePanel")) fs("fsVoicePanel").hidden = true;
      }
    });
    fs("fsSettingsClose").addEventListener("click", () => {
      panel.hidden = true;
      button.setAttribute("aria-expanded","false");
    });
    ["fsTheme","fsTextSize","fsShowWeather","fsShowChildren","fsShowNote","fsShowReminders"].forEach(id => {
      if(!fs(id))return;
      fs(id).addEventListener("change", () => {
        fsPreferences = {theme:fs("fsTheme").value,textSize:fs("fsTextSize").value,weather:fs("fsShowWeather").checked,children:fs("fsShowChildren").checked,note:fs("fsShowNote").checked,reminders:!fs("fsShowReminders")||fs("fsShowReminders").checked};
        fsWritePreferences();
      });
    });
    fs("fsResetPrefs").addEventListener("click", () => {
      fsPreferences = fsDefaultPreferences();
      fsFillPreferences();
      fsWritePreferences();
    });
    fsFillPreferences();
  }

  // Météo locale : coordonnées publiques de la commune, aucune géolocalisation de l'appareil.
  const fsWeatherUrl = "https://api.open-meteo.com/v1/forecast?latitude=48.00&longitude=-4.02&current=temperature_2m,weather_code&daily=temperature_2m_min,temperature_2m_max,precipitation_probability_max&timezone=Europe%2FParis&forecast_days=1";
  let fsWeatherNext = 0;
  let fsWeatherLoading = false;
  let fsWeatherReading = null;

  function fsWeatherCondition(code) {
    if (code === 0) return ["☀️", "Ciel dégagé"];
    if (code === 1 || code === 2) return ["🌤", "Quelques nuages"];
    if (code === 3) return ["☁️", "Couvert"];
    if (code === 45 || code === 48) return ["🌫", "Brouillard"];
    if ([51,53,55,56,57].indexOf(code) !== -1) return ["🌦", "Bruine"];
    if ([61,63,65,66,67,80,81,82].indexOf(code) !== -1) return ["🌧", "Pluie"];
    if ([71,73,75,77,85,86].indexOf(code) !== -1) return ["❄️", "Neige"];
    if ([95,96,99].indexOf(code) !== -1) return ["⛈", "Orage"];
    return ["🌡", "Conditions indisponibles"];
  }

  function fsParseWeather(payload) {
    if (!payload || !payload.current || !payload.daily) throw new Error("Prévisions indisponibles");
    const now = payload.current;
    const daily = payload.daily;
    const min = daily.temperature_2m_min && daily.temperature_2m_min[0];
    const max = daily.temperature_2m_max && daily.temperature_2m_max[0];
    const rain = daily.precipitation_probability_max && daily.precipitation_probability_max[0];
    const code = now.weather_code;
    if (![now.temperature_2m, min, max, rain, code].every(value => typeof value === "number" && Number.isFinite(value)) ||
      typeof now.time !== "string" || !daily.time || typeof daily.time[0] !== "string") {
      throw new Error("Données météo incomplètes");
    }
    return {temp:Math.round(now.temperature_2m),min:Math.round(min),max:Math.round(max),rain:Math.round(rain),
      condition:fsWeatherCondition(code),time:now.time,day:daily.time[0]};
  }

  function fsDisplayWeather(reading, stale) {
    if (!fs("fsWeather")) return;
    if (!reading) {
      fs("fsWeatherTemp").textContent = "—";
      fs("fsWeatherCondition").textContent = "Météo indisponible";
      fs("fsWeatherDetail").textContent = "Nouvelle tentative dans 5 min";
      fs("fsWeatherMeta").textContent = "Open-Meteo";
      return;
    }
    fs("fsWeatherIcon").textContent = reading.condition[0];
    fs("fsWeatherTemp").textContent = reading.temp + "°";
    fs("fsWeatherCondition").textContent = reading.condition[1];
    fs("fsWeatherDetail").textContent = "Min " + reading.min + "° · Max " + reading.max + "° · Précip. " + reading.rain + "%";
    const timestamp = reading.time.replace("T", " ");
    fs("fsWeatherMeta").textContent = (stale ? "Non actualisée · " : "") + timestamp + " · Open-Meteo";
  }

  function fsRefreshWeather() {
    if (!fsActive || !fs("fsWeather") || fs("fsWeather").hidden || fsWeatherLoading || Date.now() < fsWeatherNext) return;
    fsWeatherLoading = true;
    const request = new XMLHttpRequest();
    const finish = (ok) => {
      if (!fsWeatherLoading) return;
      fsWeatherLoading = false;
      fsWeatherNext = Date.now() + (ok ? 30 : 5) * 60000;
      fsDisplayWeather(fsWeatherReading, !ok);
    };
    request.onload = () => {
      try {
        if (request.status !== 200) throw new Error("HTTP " + request.status);
        fsWeatherReading = fsParseWeather(JSON.parse(request.responseText));
        finish(true);
      } catch (error) { finish(false); }
    };
    request.onerror = () => finish(false);
    request.ontimeout = () => finish(false);
    request.onabort = () => finish(false);
    try {
      request.open("GET", fsWeatherUrl, true);
      request.timeout = 12000;
      request.send();
    } catch (error) { finish(false); }
  }

  function setFamilyScreen(active, remember) {
    if (!fs("familyScreen")) return;
    fsActive = active;
    fs("familyScreen").hidden = !active;
    document.body.classList.toggle("family-screen-active", active);
    if (remember) {
      try { localStorage.setItem(familyScreenKey, active ? "1" : "0"); } catch (error) {}
    }
    if (active) {
      fsSelectedDate = localDateISO(new Date());
      fsFilterPerson = "Tous";
      fsApplyPreferences();
      closeMenu();
      if (mobileMoreMenu) mobileMoreMenu.classList.remove("show");
      updateFamilyClock();
      renderFamilyScreen();
    }
    window.scrollTo(0, 0);
  }

  function restoreFamilyScreen() {
    try {
      if (localStorage.getItem(familyScreenKey) === "1") setFamilyScreen(true, false);
    } catch (error) {}
  }

  function updateFamilyClock() {
    if (!fsActive) return;
    fsApplyTheme();
    const now = new Date();
    fs("fsClock").textContent = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    fs("fsDate").textContent = new Intl.DateTimeFormat("fr-FR", {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    }).format(now);
    const day = localDateISO(now);
    if (day !== fsDay) {
      fsDay = day;
      fsSelectedDate = day;
      fs("fsEventDate").value = day;
      fsWeatherNext = 0;
      renderFamilyScreen();
    }
    fsRefreshWeather();
  }

  function fsCheckRows(items, collection) {
    if (!items.length) return '<p class="fs-empty">' +
      (collection === "tasks" ? "Aucune tâche enregistrée." : "Liste de courses vide.") + '</p>';
    return items.map(item => {
      const details = collection === "tasks"
        ? [item.person || "Famille", item.routine ? "↻ Routine du jour" : [item.schoolHomework ? "Devoir" : "",item.date ? formatDate(item.date) : ""].filter(Boolean).join(" · ")].filter(Boolean).join(" · ")
        : "";
      return '<div class="fs-row' + (item.done ? ' fs-done' : '') + '">' +
        (item.schoolHomework ? schoolToggle(item,true) : item.routine ? routineToggleMarkup(item,true) : '<button type="button" class="fs-check" data-fs-collection="' + collection + '" data-fs-id="' +
        escapeHTML(item.id) + '" data-fs-done="' + (item.done ? "1" : "0") + '" aria-pressed="' +
        (item.done ? "true" : "false") + '" aria-label="' + (item.done ? "Rétablir " : "Cocher ") +
        escapeHTML(item.title || "") + '">' + (item.done ? "✓" : "") + '</button>') +
        '<div class="fs-row-body"><strong>' + escapeHTML(item.title || "") + '</strong>' +
        (details ? '<small>' + escapeHTML(details) + '</small>' : '') + '</div>' +
        (collection === "tasks" && fs("fsPeople") ? fsAvatarMarkup(item.person,true) : "") + '</div>';
    }).join("");
  }

  function renderFamilyScreenLegacy() {
    if (!fsActive) return;
    const ready = !!(syncReady && currentUser && currentUser.uid === ADMIN_UID && userRef);
    const cached = !ready && localDataAvailable && currentUser && currentUser.uid === ADMIN_UID;
    fs("fsStatus").textContent = ready ? (fsBusy ? "Enregistrement…" : "Données familiales") :
      (syncIssue || "Connexion aux données…") + (cached ? " · Copie locale, lecture seule" : "");
    if (fs("fsRetry")) fs("fsRetry").hidden = !syncIssue || ready;
    if (!ready && !cached) {
      ["fsEvents", "fsTasks", "fsShopping"].forEach(id => {
        fs(id).innerHTML = '<p class="fs-empty">' + escapeHTML(syncIssue || "Chargement…") + '</p>';
      });
      fs("fsTaskCount").textContent = "";
      fs("fsShoppingCount").textContent = "";
    } else {
      try {
      const now = new Date();
      const iso = localDateISO(now);
      const end = new Date(now);
      end.setDate(end.getDate() + 6);
      const events = getEventsBetween(iso, localDateISO(end)).sort((a,b) =>
        a.occurrenceDate.localeCompare(b.occurrenceDate) ||
        Number(!!b.allDay) - Number(!!a.allDay) ||
        String(a.startTime || "").localeCompare(String(b.startTime || ""))
      );
      let last = "";
      fs("fsEvents").innerHTML = events.length ? events.map(item => {
        const day = item.occurrenceDate;
        const heading = day !== last ? '<h3 class="fs-day">' +
          escapeHTML(day === iso ? "Aujourd’hui" : formatDate(day, {weekday:"long",day:"numeric",month:"long"})) + '</h3>' : "";
        last = day;
        const time = item.allDay ? "Journée" : item.startTime || "Libre";
        const detail = [item.person || "Famille", item.location || ""].filter(Boolean).join(" · ");
        return heading + '<div class="fs-row fs-person-event ' + escapeHTML(getPersonColorClass(item.person)) + '"><span class="fs-time">' + escapeHTML(time) +
          '</span><div class="fs-row-body"><strong>' + escapeHTML(item.title || "") +
          '</strong><small>' + escapeHTML(detail) + '</small></div></div>';
      }).join("") : '<p class="fs-empty">Rien de prévu dans les 7 prochains jours.</p>';
      } catch (error) {
        console.error("Agenda écran familial :", error);
        fs("fsEvents").innerHTML = '<p class="fs-empty">Agenda indisponible.</p>';
      }
      try {
      const tasks = data.tasks.filter(Boolean).sort((a,b) => Number(!!a.done) - Number(!!b.done) ||
        String(a.date || "9999").localeCompare(String(b.date || "9999")));
      fs("fsTaskCount").textContent = "(" + tasks.filter(item => !item.done).length + ")";
      fs("fsTasks").innerHTML = fsCheckRows(tasks, "tasks");
      } catch (error) {
        console.error("Tâches écran familial :", error);
        fs("fsTasks").innerHTML = '<p class="fs-empty">Tâches indisponibles.</p>';
      }
      try {
      const shopping = data.shopping.filter(Boolean).sort((a,b) => Number(!!a.done) - Number(!!b.done));
      fs("fsShoppingCount").textContent = "(" + shopping.filter(item => !item.done).length + ")";
      fs("fsShopping").innerHTML = fsCheckRows(shopping, "shopping");
      } catch (error) {
        console.error("Courses écran familial :", error);
        fs("fsShopping").innerHTML = '<p class="fs-empty">Courses indisponibles.</p>';
      }
    }
    fs("familyScreen").querySelectorAll(".fs-add, .fs-check, .fs-form button").forEach(button => {
      button.disabled = !ready || fsBusy;
    });
  }



  let homeFilterPerson = "Tous";
  const fsPeople = [
    {name:"Tous",key:"all",fallback:"👪"},
    {name:"Grégory",key:"gregory",fallback:"👨"},
    {name:"Marion",key:"marion",fallback:"👩"},
    {name:"Emma",key:"emma",fallback:"👧"},
    {name:"Jade",key:"jade",fallback:"👧"},
    {name:"Vaïko",key:"vaiko",fallback:"🐶"}
  ];


  function homePersonMatches(item) {
    if (homeFilterPerson === "Tous") return true;
    const person = item && item.person || "Famille";
    return person === homeFilterPerson || (person === "Les deux" && (homeFilterPerson === "Emma" || homeFilterPerson === "Jade"));
  }

  function renderHomePersonBar() {
    const bar = document.getElementById("homePersonBar");
    if (!bar) return;
    if (!bar.querySelector("[data-home-person]")) {
      bar.innerHTML = fsPeople.map(member => '<button type="button" class="home-person-filter" data-home-person="' +
        escapeHTML(member.name) + '" aria-pressed="false">' + fsAvatarMarkup(member.name,false) +
        '<span>' + escapeHTML(member.name) + '</span></button>').join("");
    }
    bar.querySelectorAll("[data-home-person]").forEach(button => {
      const selected = button.dataset.homePerson === homeFilterPerson;
      button.classList.toggle("selected",selected);
      button.setAttribute("aria-pressed",selected ? "true" : "false");
    });
    const title = document.getElementById("homePrioritiesTitle");
    if (title) title.textContent = homeFilterPerson === "Tous" ? "Les priorités du jour" : "Les priorités · " + homeFilterPerson;
  }

  function initializeHomeDashboard() {
    const bar = document.getElementById("homePersonBar");
    if (!bar) return;
    bar.addEventListener("click", event => {
      const button = event.target.closest("[data-home-person]");
      if (!button || !fsPeople.some(member => member.name === button.dataset.homePerson)) return;
      homeFilterPerson = button.dataset.homePerson;
      renderDailyPriorities();
      refreshFamilyAvatars();
    });
  }

  function fsAvatarMarkup(person, small) {
    const member = fsPeople.find(entry => entry.name === person) || fsPeople[0];
    return '<span class="fs-avatar fs-av-' + member.key + (small ? ' fs-avatar-small' : '') +
      '" data-fs-avatar-key="' + member.key + '" aria-hidden="true"><span>' + member.fallback + '</span></span>';
  }


  // Les portraits sont stockés uniquement dans les données Firebase du compte familial.
  function refreshFamilyAvatars() {
    const authorized = currentUser && currentUser.uid === ADMIN_UID;
    const avatars = authorized ? validFamilyAvatars(data.familyAvatars) : {};
    document.querySelectorAll("[data-fs-avatar-key]").forEach(element => {
      const key = element.dataset.fsAvatarKey;
      const src = avatars[key];
      let image = element.querySelector("img.family-avatar-image");
      if (!src) {
        if (image) { image.removeAttribute("src"); image.hidden = true; }
        element.classList.remove("has-family-avatar");
        return;
      }
      if (!image) {
        image = document.createElement("img");
        image.className = "family-avatar-image";
        image.alt = "";
        image.setAttribute("aria-hidden","true");
        element.appendChild(image);
      }
      if (image.getAttribute("src") !== src) image.setAttribute("src",src);
      image.hidden = false;
      element.classList.add("has-family-avatar");
    });
    const importInput = fs("familyAvatarImport");
    if (importInput) importInput.disabled = !(authorized && syncReady && userRef) || fsBusy;
    const status = fs("familyAvatarStatus");
    if (status && !status.dataset.importing) {
      const count = Object.keys(avatars).length;
      status.textContent = !syncReady ? "En attente de synchronisation." : count + "/5 avatars personnalisés.";
    }
  }

  function initializeFamilyAvatarImport() {
    const input = fs("familyAvatarImport"), status = fs("familyAvatarStatus");
    if (!input || !status) return;
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      if (!file) return;
      if (!syncReady || !currentUser || currentUser.uid !== ADMIN_UID || !userRef || fsBusy) {
        status.textContent = "Connectez-vous et attendez la synchronisation.";
        input.value = "";
        return;
      }
      if (file.size > 500000) {
        status.textContent = "Fichier trop volumineux.";
        input.value = "";
        return;
      }
      const ref = userRef;
      const uid = currentUser.uid;
      const reader = new FileReader();
      status.dataset.importing = "1";
      input.disabled = true;
      status.textContent = "Lecture du fichier…";
      const fail = message => {
        status.textContent = message;
        delete status.dataset.importing;
        input.disabled = !syncReady;
        input.value = "";
      };
      reader.onerror = () => fail("Impossible de lire le fichier.");
      reader.onload = async () => {
        try {
          const pack = JSON.parse(String(reader.result));
          const avatars = validFamilyAvatars(pack && pack.avatars);
          if (!pack || pack.format !== "family-hub-avatars-v1" || Object.keys(avatars).length !== 5) throw new Error("Format invalide : cinq avatars sont nécessaires.");
          if (!syncReady || !currentUser || currentUser.uid !== uid || userRef !== ref) throw new Error("Connexion interrompue.");
          status.textContent = "Enregistrement des avatars…";
          await ref.child("familyAvatars").set(avatars);
          if (!currentUser || currentUser.uid !== uid || userRef !== ref) throw new Error("Connexion interrompue.");
          data.familyAvatars = avatars;
          localSave();
          renderAll();
          fail("Les cinq avatars sont enregistrés.");
        } catch (error) {
          console.error("Import avatars :",error);
          fail("Import impossible. Vérifiez le fichier et la connexion.");
        }
      };
      reader.readAsText(file);
    });
  }

  function fsPersonMatches(item) {
    if (fsFilterPerson === "Tous") return true;
    const person = item && item.person || "Famille";
    if (person === fsFilterPerson) return true;
    return person === "Les deux" && (fsFilterPerson === "Emma" || fsFilterPerson === "Jade");
  }

  function fsRenderPeople() {
    const bar = fs("fsPeople");
    if (!bar) return;
    // Keep existing buttons so a data update does not steal focus or scroll.
    if (!bar.querySelector("[data-fs-person]")) {
      bar.innerHTML = fsPeople.map(member => '<button type="button" class="fs-person-filter" data-fs-person="' +
        escapeHTML(member.name) + '" aria-pressed="false">' + fsAvatarMarkup(member.name,false) +
        '<span class="fs-person-name">' + escapeHTML(member.name) + '</span></button>').join("");
    }
    bar.querySelectorAll("[data-fs-person]").forEach(button => {
      const selected = button.dataset.fsPerson === fsFilterPerson;
      button.classList.toggle("selected",selected);
      button.setAttribute("aria-pressed",selected ? "true" : "false");
    });
    const emma = fs("fsEmmaCard"), jade = fs("fsJadeCard");
    if (emma) emma.hidden = !fsPreferences.children || (fsFilterPerson !== "Tous" && fsFilterPerson !== "Emma");
    if (jade) jade.hidden = !fsPreferences.children || (fsFilterPerson !== "Tous" && fsFilterPerson !== "Jade");
    const secondary = fs("fsSecondaryModules");
    if (secondary) secondary.hidden = (!emma || emma.hidden) && (!jade || jade.hidden) && !fsPreferences.note;
  }

  function fsDatesFor(now) {
    return [0,1,2,3,4].map(offset => {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12);
      return {iso:localDateISO(day),number:day.getDate(),
        month:new Intl.DateTimeFormat("fr-FR",{month:"short"}).format(day),
        weekday:offset === 0 ? "Aujourd’hui" : new Intl.DateTimeFormat("fr-FR",{weekday:"short"}).format(day)};
    });
  }

  function fsSafeDate(value) {
    if (!value) return "";
    try { return formatDate(value); } catch (error) { return ""; }
  }

  function fsRenderChild(person) {
    const prefix = person === "Emma" ? "fsEmma" : "fsJade";
    const missions = data.childMissions.filter(item => item && (item.person === person || item.person === "Les deux"));
    const points = missions.filter(item => item.done).reduce((sum,item) => sum + (Number(item.points) || 0),0);
    fs(prefix+"Points").textContent = "★ " + points + " pts";
    const today = localDateISO(new Date());
    const visible = missions.filter(item => !item.date || item.date <= today).sort((a,b) => Number(!!a.done)-Number(!!b.done));
    fs(prefix+"Missions").innerHTML = visible.length ? visible.map(item =>
      '<div class="fs-row' + (item.done ? ' fs-done' : '') + '">' +
      '<button class="fs-check" type="button" data-fs-collection="childMissions" data-fs-id="' + escapeHTML(item.id) +
      '" data-fs-done="' + (item.done?"1":"0") + '" aria-pressed="' + (item.done?"true":"false") + '" aria-label="' +
      escapeHTML((item.done?"Rétablir ":"Valider ")+(item.title||"")) + '">' + (item.done?"✓":"") + '</button>' +
      '<div class="fs-row-body"><strong>' + escapeHTML(item.title||"") + '</strong><small>' +
      escapeHTML((Number(item.points)||0) + " pts" + (item.person === "Les deux" ? " · Mission commune" : "")) + '</small></div></div>'
    ).join("") : '<p class="fs-empty">Aucune mission pour aujourd’hui.</p>';
    const goals = data.childGoals.filter(item => item && (item.person === person || item.person === "Les deux"));
    fs(prefix+"Goals").innerHTML = goals.length ? goals.map(goal => {
      const target = Math.max(1,Number(goal.points)||1), progress = Math.max(0,Math.min(100,Math.round(points/target*100)));
      return '<div class="fs-goal"><small>' + escapeHTML(goal.title||"Objectif") + ' · ' + points + '/' + target + ' pts</small>' +
        '<div class="fs-progress" role="progressbar" aria-valuenow="' + progress + '" aria-valuemin="0" aria-valuemax="100" aria-label="Progression"><span style="width:' + progress + '%"></span></div></div>';
    }).join("") : "";
  }

  function renderFamilyScreen() {
    if (!fsActive) return;
    if (!fs("fsDates")) { renderFamilyScreenLegacy(); return; }
    fsRenderPeople();
    const now = new Date(), days = fsDatesFor(now);
    if (!days.some(day => day.iso === fsSelectedDate)) fsSelectedDate = days[0].iso;
    fs("fsDates").innerHTML = days.map(day =>
      '<button type="button" class="fs-date-tile' + (day.iso === fsSelectedDate ? ' selected' : '') + '" data-fs-date="' +
      day.iso + '" aria-pressed="' + (day.iso === fsSelectedDate ? "true":"false") + '"><span>' + escapeHTML(day.weekday) +
      '</span><strong>' + day.number + '</strong><small>' + escapeHTML(day.month) + '</small></button>'
    ).join("");
    fs("fsAgendaLabel").textContent = fsSelectedDate === days[0].iso ? "Aujourd’hui" :
      formatDate(fsSelectedDate,{weekday:"long",day:"numeric",month:"long"});
    const ready = !!(syncReady && currentUser && currentUser.uid === ADMIN_UID && userRef);
    const cached = !ready && localDataAvailable && currentUser && currentUser.uid === ADMIN_UID;
    fs("fsStatus").textContent = ready ? (fsBusy ? "Enregistrement…" : "Données familiales") :
      (syncIssue || "Connexion aux données…") + (cached ? " · Copie locale, lecture seule" : "");
    if (fs("fsRetry")) fs("fsRetry").hidden = !syncIssue || ready;
    const fallback = '<p class="fs-empty">' + escapeHTML(syncIssue || "Chargement…") + '</p>';
    try {renderReminderPanel("screen");} catch(error) {console.error("Rappels :",error);}
    if (!ready && !cached) {
      ["fsEvents","fsTasks","fsEmmaMissions","fsJadeMissions","fsNote","fsEmmaSchool","fsJadeSchool"].forEach(id => { if(fs(id)) fs(id).innerHTML = fallback; });
      ["fsTaskCount","fsEmmaPoints","fsJadePoints","fsEmmaGoals","fsJadeGoals"].forEach(id => fs(id).textContent = "");
    } else {
      try {
        const events = getEventsBetween(fsSelectedDate,fsSelectedDate).filter(fsPersonMatches).sort((a,b) => Number(!!b.allDay)-Number(!!a.allDay) ||
          String(a.startTime||"").localeCompare(String(b.startTime||"")));
        fs("fsEvents").innerHTML = events.length ? events.map(item => {
          const time = item.allDay ? "Journée" : item.startTime || "Libre";
          const detail = [item.person||"Famille",item.location||""].filter(Boolean).join(" · ");
          return '<div class="fs-row fs-person-event ' + escapeHTML(getPersonColorClass(item.person)) + '"><span class="fs-time">' +
            escapeHTML(time) + '</span><div class="fs-row-body"><strong>' + escapeHTML(item.title||"") +
            '</strong><small>' + escapeHTML(detail) + '</small></div>' + fsAvatarMarkup(item.person,true) + '</div>';
        }).join("") : '<p class="fs-empty">Rien de prévu ce jour-là.</p>';
      } catch (error) { console.error(error); fs("fsEvents").innerHTML = '<p class="fs-empty">Agenda indisponible.</p>'; }
      try {
        const pending = pendingWithRoutines(localDateISO(new Date())).filter(fsPersonMatches).sort((a,b) =>
          String(a.date||"9999").localeCompare(String(b.date||"9999")));
        fs("fsTaskCount").textContent = "(" + pending.length + ")";
        fs("fsTasks").innerHTML = pending.length ? fsCheckRows(pending,"tasks") : '<p class="fs-empty">Tout est fait !</p>';
      } catch (error) { console.error(error); fs("fsTasks").innerHTML = '<p class="fs-empty">Tâches indisponibles.</p>'; }
      ["Emma","Jade"].forEach(person => {
        try { fsRenderChild(person); renderSchoolChild(person,fsSelectedDate); } catch (error) {
          console.error(error); fs(person === "Emma" ? "fsEmmaMissions" : "fsJadeMissions").innerHTML = '<p class="fs-empty">Missions indisponibles.</p>';
        }
      });
      // Seules les notes volontairement publiées dans cette catégorie sont visibles.
      try {
        const note = data.familyNotes.find(item => item && item.category === "Écran familial");
        fs("fsNote").innerHTML = note ? '<p class="fs-message">' + escapeHTML(note.content||"") +
          '</p><small>' + escapeHTML(fsSafeDate(note.date)) + '</small>' : '<p class="fs-empty">Aucun mot publié.</p>';
      } catch (error) { console.error(error); fs("fsNote").innerHTML = '<p class="fs-empty">Mot indisponible.</p>'; }
    }
    fs("familyScreen").querySelectorAll(".fs-add, .fs-check, .fs-form button, .fs-voice-form button").forEach(button => {
      button.disabled = !ready || fsBusy || routineBusy;
    });
    refreshFamilyAvatars();
  }

  function fsOpenForm(id) {
    fs("familyScreen").querySelectorAll(".fs-form").forEach(item => { item.hidden = true; });
    fs(id).hidden = false;
  }

  function fsPrepareVoice(text, kind) {
    const lower = text.toLocaleLowerCase("fr-FR");
    if (kind === "auto") {
      if (/^(mot|message|laisse|laisser|écris|ecris)/i.test(lower) || /\b(mot de la famille|message familial)\b/i.test(lower)) kind = "note";
      else if (/\b(rendez-vous|rdv|réunion|anniversaire|match|danse|médecin|dentiste|événement)\b/i.test(lower)) kind = "events";
      else if (/^note\b/i.test(lower) && !/\b(demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b/i.test(lower)) kind = "note";
      else if (/\b(tâche|tache|préparer|preparer|ranger|nettoyer|rappeler|il faut)\b/i.test(lower)) kind = "tasks";
      else kind = "events";
    }
    if (kind === "note") {
      fsOpenForm("fsNoteForm");
      fs("fsNoteContent").value = text;
    } else {
      const clean = text.replace(/^(ajoute[r]?|crée[r]?|cree[r]?|programme[r]?|note[r]?)\s+(une?\s+)?(tâche|tache|événement|evenement)?\s*/i,"").trim() || text;
      const parsed = parseVoicePlanning(clean.replace(/’/g,"'").replace(/\b(après-demain|demain)\b/gi, match => match.toLowerCase()));
      if (kind === "tasks") {
        fsOpenForm("fsTaskForm");
        fs("fsTaskTitle").value = parsed.title;
        fs("fsTaskPerson").value = parsed.person;
        fs("fsTaskDate").value = /\b(aujourd'hui|demain|après-demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b|\d{1,2}[\/-]\d{1,2}/i.test(clean.replace(/’/g,"'")) ? parsed.date : "";
      } else {
        fsOpenForm("fsEventForm");
        fs("fsEventTitle").value = parsed.title;
        fs("fsEventDate").value = parsed.date;
        fs("fsEventTime").value = parsed.startTime;
        fs("fsEventPerson").value = parsed.person;
        if (fs("fsEventLocation")) fs("fsEventLocation").value = parsed.location || "";
      }
    }
    fs("fsVoicePanel").hidden = true;
    fs("fsFeedback").textContent = "Vérifiez les informations, puis enregistrez.";
  }

  function fsOpenVoice() {
    fs("fsVoicePanel").hidden = false;
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    const status = fs("fsVoiceStatus");
    if (!Speech) {
      status.textContent = "Utilisez le micro du clavier, s’il est disponible, ou écrivez votre directive.";
      fs("fsVoiceText").focus();
      return;
    }
    try {
      if (fsRecognition) fsRecognition.abort();
      fsRecognition = new Speech();
      fsRecognition.lang = "fr-FR";
      fsRecognition.continuous = false;
      fsRecognition.interimResults = false;
      status.textContent = "Je vous écoute…";
      fsRecognition.onresult = event => {
        fs("fsVoiceText").value = event.results[0][0].transcript.trim();
        status.textContent = "Vérifiez la transcription, puis appuyez sur Préparer.";
      };
      fsRecognition.onerror = () => {
        status.textContent = "Micro indisponible. Utilisez le clavier ou sa dictée.";
        fs("fsVoiceText").focus();
      };
      fsRecognition.onend = () => {
        if (status.textContent === "Je vous écoute…") status.textContent = "Dictez au clavier ou écrivez votre directive.";
      };
      fsRecognition.start();
    } catch (error) {
      status.textContent = "Micro indisponible. Utilisez le clavier ou sa dictée.";
      fs("fsVoiceText").focus();
    }
  }

  // Les actions de cet écran n'écrivent que la collection concernée.
  async function fsMutate(collection, change, message) {
    if (fsBusy || routineBusy || !syncReady || !currentUser || currentUser.uid !== ADMIN_UID || !userRef) return false;
    if (["tasks", "events", "shopping", "childMissions", "familyNotes"].indexOf(collection) === -1) return false;
    fsBusy = true;
    fs("fsFeedback").textContent = "Enregistrement en cours…";
    renderFamilyScreen();
    try {
      const result = await userRef.child(collection).transaction(value => {
        // Ne pas remplacer un format inattendu, ni écraser d'autres collections.
        if (value !== null && !Array.isArray(value)) return;
        return change(value ? value.slice() : []);
      }, undefined, false);
      if (!result.committed) throw new Error("Écriture non confirmée.");
      fs("fsFeedback").textContent = message;
      // Conserver le récapitulatif de notifications existant.
      if (currentUser) currentUser.getIdToken().then(token => fetch(
        "https://family-hub-api.pasquet-gregory.workers.dev/push/snapshot",
        {method:"POST", headers:{"Authorization":"Bearer " + token}}
      )).catch(error => console.error("Récapitulatif :", error));
      return true;
    } catch (error) {
      console.error("Écran familial :", error);
      fs("fsFeedback").textContent = "Enregistrement impossible. Vérifiez la connexion et réessayez.";
      return false;
    } finally {
      fsBusy = false;
      renderFamilyScreen();
    }
  }

  function initializeFamilyScreen() {
    if (!fs("familyScreen") || !fs("fsLaunch")) return;
    fsInitializePreferences();
    fs("fsLaunch").addEventListener("click", () => setFamilyScreen(true, true));
    fs("fsExit").addEventListener("click", () => setFamilyScreen(false, true));
    if (fs("fsRetry")) fs("fsRetry").addEventListener("click", () => {
      if (currentUser && !syncReady && !fsBusy) startCloudSync(currentUser);
    });
    fs("familyScreen").addEventListener("click", event => {
      const person = event.target.closest("[data-fs-person]");
      if (person) {
        if (fsPeople.some(member => member.name === person.dataset.fsPerson)) {
          fsFilterPerson = person.dataset.fsPerson;
          renderFamilyScreen();
        }
        return;
      }
      const day = event.target.closest("[data-fs-date]");
      if (day) { fsSelectedDate = day.dataset.fsDate; fs("fsEventDate").value = fsSelectedDate; renderFamilyScreen(); return; }
      const opener = event.target.closest("[data-fs-form]");
      if (opener) {
        const form = fs(opener.dataset.fsForm);
        const open = form.hidden;
        fs("familyScreen").querySelectorAll(".fs-form").forEach(item => { item.hidden = true; });
        form.hidden = !open;
        if (open) {
          if (fsFilterPerson !== "Tous") {
            if (form.id === "fsEventForm") fs("fsEventPerson").value = fsFilterPerson;
            if (form.id === "fsTaskForm") fs("fsTaskPerson").value = fsFilterPerson;
          }
          const field = form.querySelector("input,textarea"); if (field) field.focus();
        }
        return;
      }
      const check = event.target.closest("[data-fs-collection]");
      if (!check) return;
      const collection = check.dataset.fsCollection;
      const id = check.dataset.fsId;
      const done = check.dataset.fsDone !== "1";
      fsMutate(collection, items => {
        const index = items.findIndex(item => item && String(item.id) === id);
        if (index < 0) return;
        items[index] = Object.assign({}, items[index], {done:done});
        return items;
      }, done ? "Élément coché." : "Élément rétabli.");
    });
    fs("fsTaskForm").addEventListener("submit", async event => {
      event.preventDefault();
      const title = fs("fsTaskTitle").value.trim();
      if (!title) return;
      const frequency = fs("fsTaskRecurrence");
      if (frequency && frequency.value !== "none") {
        if (await addRoutine(title,fs("fsTaskPerson").value,fs("fsTaskDate").value,"normal",frequency.value)) {
          event.target.reset(); event.target.hidden = true;
          if (fs("fsTaskDateLabel")) fs("fsTaskDateLabel").textContent = "Échéance (facultative)";
        }
        return;
      }
      const item = {id:makeId(),title:title,person:fs("fsTaskPerson").value,date:fs("fsTaskDate").value,priority:"normal",done:false,createdAt:Date.now()};
      if (await fsMutate("tasks", items => { items.push(item); return items; }, "Tâche ajoutée.")) {
        event.target.reset(); event.target.hidden = true;
      }
    });
    if (fs("fsShoppingForm")) fs("fsShoppingForm").addEventListener("submit", async event => {
      event.preventDefault();
      const title = fs("fsShoppingTitle").value.trim();
      if (!title) return;
      const item = {id:makeId(),title:title,done:false};
      if (await fsMutate("shopping", items => { items.push(item); return items; }, "Produit ajouté.")) {
        event.target.reset(); event.target.hidden = true;
      }
    });
    if (fs("fsNoteForm")) fs("fsNoteForm").addEventListener("submit", async event => {
      event.preventDefault();
      const content = fs("fsNoteContent").value.trim();
      if (!content) return;
      const item = {id:makeId(),title:"Mot de la famille",content:content,category:"Écran familial",date:localDateISO(new Date())};
      if (await fsMutate("familyNotes", items => { items.unshift(item); return items; }, "Mot publié.")) { event.target.reset(); event.target.hidden = true; }
    });
    if (fs("fsMic")) {
      fs("fsMic").addEventListener("click", fsOpenVoice);
      fs("fsVoiceClose").addEventListener("click", () => { if (fsRecognition) fsRecognition.abort(); fs("fsVoicePanel").hidden = true; });
      fs("fsVoiceForm").addEventListener("submit", event => { event.preventDefault(); const text = fs("fsVoiceText").value.trim(); if (text) fsPrepareVoice(text,fs("fsVoiceKind").value); });
    }
    fs("fsEventForm").addEventListener("submit", async event => {
      event.preventDefault();
      const title = fs("fsEventTitle").value.trim();
      const date = fs("fsEventDate").value;
      const time = fs("fsEventTime").value;
      if (!title || !date) return;
      const item = {id:makeId(),title:title,date:date,person:fs("fsEventPerson").value,allDay:!time,startTime:time,endTime:"",location:fs("fsEventLocation") ? fs("fsEventLocation").value.trim() : "",notes:"",recurrence:"none",recurrenceEnd:""};
      if (await fsMutate("events", items => { items.push(item); return items; }, "Événement ajouté.")) {
        event.target.reset(); fs("fsEventDate").value = fsSelectedDate || localDateISO(new Date()); event.target.hidden = true;
      }
    });
    setInterval(updateFamilyClock, 1000);
  }


function renderAll() {
  // Un module d'affichage défaillant ne doit pas bloquer les autres ni Firebase.
  [
    renderFamilyScreen, initializeFamilyAssistant, initializePushNotifications, initializeFamilyProfiles,
    initializeDogProfileForm, renderDogProfile, renderTasks, renderEvents, renderMonthlyCalendar,
    renderWeeklyCalendar, renderDailyPriorities, renderPlanning, renderShopping, renderBudget,
    renderDashboardSummary, renderHouse, renderFamilyNotes, renderVehicles, renderChildren, renderRoutineList, renderSchool, refreshFamilyAvatars
  ].forEach(render => {
    try { render(); } catch (error) { console.error("Family Hub affichage :", render.name, error); }
  });
}

// ==========================================
// NOTIFICATIONS FAMILIALES
// ==========================================

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const rawData = window.atob(base64);

  return Uint8Array.from(
    [...rawData].map(char => char.charCodeAt(0))
  );
}

function initializePushNotifications() {
  const button = document.getElementById("enablePushNotifications");
  const status = document.getElementById("pushNotificationsStatus");

  if (!button || !status) return;

  button.addEventListener("click", async () => {
    try {
      if (!currentUser) {
        throw new Error("Connectez-vous d'abord à Family Hub.");
      }

      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        throw new Error("Les notifications ne sont pas prises en charge ici.");
      }

      if (!window.isSecureContext) {
        throw new Error("Une connexion HTTPS est nécessaire.");
      }

      button.disabled = true;
      status.textContent = "Activation des notifications...";

      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error("Autorisation des notifications refusée.");
      }

      const registration = await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
      }

      const token = await currentUser.getIdToken();

      const response = await fetch(
        "https://family-hub-api.pasquet-gregory.workers.dev/push/subscribe",
        {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + token,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(subscription)
        }
      );

      if (!response.ok) {
  throw new Error(await response.text());
}

// Enregistrer immédiatement les données familiales
status.textContent = "Préparation du récapitulatif...";

const snapshotResponse = await fetch(
  "https://family-hub-api.pasquet-gregory.workers.dev/push/snapshot",
  {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + token
    }
  }
);

if (!snapshotResponse.ok) {
  throw new Error(
    "Récapitulatif impossible : " + await snapshotResponse.text()
  );
}

status.textContent =
  "Notifications activées et récapitulatif familial enregistré.";
button.textContent = "Notifications activées";

    } catch (error) {
      console.error("Notifications Family Hub :", error);
      status.textContent = error.message || "Impossible d'activer les notifications.";
    } finally {
      button.disabled = false;
    }
  });
}

  // ==========================================
  // DÉMARRAGE
  // ==========================================


  // Enregistrement du service worker pour les notifications
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./service-worker.js")
      .then(() => {
        console.log("Family Hub : service worker enregistré.");
      })
      .catch(error => {
        console.error("Erreur service worker :", error);
      });
  }

  // L'authentification est initialisée avant le premier affichage.
  // Une erreur dans un module d'affichage ne bloque donc plus le formulaire.
  hideApplication();
  initializeFamilyScreen();
  initializeRoutines();
  initializeSchool();
  initializeChildrenTabs();
  initializeReminders();
  initializeHomeDashboard();
  initializeFamilyAvatarImport();
  initializeAuthentication();
  renderAll();

})();
