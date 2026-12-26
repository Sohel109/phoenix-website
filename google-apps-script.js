// ==========================================
// 1. SERVICES WEB (doGet et doPost pour le site)
// ==========================================

// Fonction pour permettre au Bureau de lister tous les membres (doGet)
function doGet(e) {
  var action = e.parameter.action;
  
  if (action === 'listUsers') {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0]; // Prend la première feuille
    var data = sheet.getDataRange().getValues();
    var users = [];
    var guardianId = siteGuardianId();
    
    for (var i = 1; i < data.length; i++) {
      if (data[i][1]) { // Si la colonne 'name' n'est pas vide
        var rawProjects = data[i][5] ? data[i][5].toString() : "";
        var projectIds = rawProjects
          .split(',')
          .map(function(item) { return parseInt(item.trim(), 10); })
          .filter(function(num) { return !isNaN(num); });

        users.push({
          id: data[i][0].toString(),
          name: data[i][1].toString(),
          role: data[i][4] ? data[i][4].toString() : 'tuteur',
          projectIds: projectIds
        });
        var listed = users[users.length - 1];
        if (listed.role === 'bureau' && listed.id === guardianId) listed.isGuardian = true;
      }
    }
    
    return ContentService.createTextOutput(JSON.stringify({ success: true, users: users, projectChefs: publicProjectChefs() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  
  if (action === 'getPlanningData') {
    try {
      var planningData = getPlanningDataInternal();
      return ContentService.createTextOutput(JSON.stringify(planningData))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  // Stockage générique clé/valeur (JSON) pour le contenu éditable du site :
  // pôles, membres du Bureau, documents, événements... un "key" par type de contenu.
  if (action === 'getSiteContent') {
    try {
      var key = e.parameter.key;
      var value = getSiteContentInternal(key);
      return ContentService.createTextOutput(JSON.stringify({ success: true, key: key, value: value }))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  // Fiches publiques des nommés au tuteur du mois et leurs photos (lues sans compte par le site).
  // Actualités publiées et réels Instagram (lus sans compte par le site).
  if (action === 'getNews' || action === 'getPublicImage') {
    try {
      var newsOut = action === 'getNews' ? getPublicNews() : getPublicImage(e.parameter.id);
      return ContentService.createTextOutput(JSON.stringify(newsOut))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (action === 'getNominees' || action === 'getNomineePhoto') {
    try {
      var nomineeResult = action === 'getNominees' ? getPublicNominees() : getPublicImage(e.parameter.id);
      return ContentService.createTextOutput(JSON.stringify(nomineeResult))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Action inconnue" }))
      .setMimeType(ContentService.MimeType.JSON);
}

// Fonction de login et d'écriture de planning (doPost)
function doPost(e) {
  var postData = JSON.parse(e.postData.contents);
  var action = postData.action;

  var voteResult = handleVoteAction(action, postData);
  if (voteResult) {
    return ContentService.createTextOutput(JSON.stringify(voteResult))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var newsResult = handleNewsAction(action, postData);
  if (newsResult) {
    return ContentService.createTextOutput(JSON.stringify(newsResult))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var childrenResult = handleChildrenAction(action, postData);
  if (childrenResult) {
    return ContentService.createTextOutput(JSON.stringify(childrenResult))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var goutersResult = handleGoutersAction(action, postData);
  if (goutersResult) {
    return ContentService.createTextOutput(JSON.stringify(goutersResult))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var hoursResult = handleHoursAction(action, postData);
  if (hoursResult) {
    return ContentService.createTextOutput(JSON.stringify(hoursResult))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var memberBookingResult = handleMemberBookingAction(action, postData);
  if (memberBookingResult) {
    return ContentService.createTextOutput(JSON.stringify(memberBookingResult))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var sessionResult = handleSessionAction(action, postData);
  if (sessionResult) {
    return ContentService.createTextOutput(JSON.stringify(sessionResult))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var teamResult = handleTeamAction(action, postData);
  if (teamResult) {
    return ContentService.createTextOutput(JSON.stringify(teamResult))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // Le contenu du site (pôles...) n'est modifiable que par le Bureau.
  if (action === 'saveSiteContent' || action === 'updateSiteContentEntry') {
    var contentRefusal = siteContentRefusal(postData);
    if (contentRefusal) {
      return ContentService.createTextOutput(JSON.stringify(contentRefusal))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (action === 'saveSiteContent') {
    var lock1 = LockService.getScriptLock();
    try {
      lock1.waitLock(15000);
      saveSiteContentInternal(postData.key, postData.value);
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    } finally {
      lock1.releaseLock();
    }
  }

  // Met à jour UN SEUL élément (ex: un pôle) au sein du tableau stocké sous "key",
  // en le lisant/fusionnant/écrivant sous verrou pour éviter qu'une sauvegarde
  // n'écrase le travail d'une autre personne en train d'éditer autre chose en même temps.
  if (action === 'updateSiteContentEntry') {
    var lock2 = LockService.getScriptLock();
    try {
      lock2.waitLock(15000);
      var updatedList = updateSiteContentEntryInternal(postData.key, postData.entryId, postData.entry);
      return ContentService.createTextOutput(JSON.stringify({ success: true, value: updatedList }))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    } finally {
      lock2.releaseLock();
    }
  }

  // Si c'est une action de planning
  if (action === 'syncBooking') {
    try {
      var sheet = getOrCreateSheet("Bookings", ["id", "slotId", "userId", "userName", "weekKey", "status", "validatedBy", "validatedAt"]);
      var data = sheet.getDataRange().getValues();
      var foundRow = -1;
      var duplicateRows = [];
      
      var targetId = postData.booking.id ? postData.booking.id.toString() : "";
      var targetUserId = postData.booking.userId ? postData.booking.userId.toString() : "";
      var targetSlotId = postData.booking.slotId ? postData.booking.slotId.toString() : "";
      var targetWeekKey = postData.booking.weekKey ? postData.booking.weekKey.toString() : "";
      
      for (var i = 1; i < data.length; i++) {
        var rowId = data[i][0] ? data[i][0].toString() : "";
        var rowSlotId = data[i][1] ? data[i][1].toString() : "";
        var rowUserId = data[i][2] ? data[i][2].toString() : "";
        var rowWeekKey = data[i][4] ? data[i][4].toString() : "";
        
        var matchesId = targetId !== "" && rowId === targetId;
        var matchesTriplet = targetUserId !== "" && targetSlotId !== "" && targetWeekKey !== "" &&
                             rowUserId === targetUserId && rowSlotId === targetSlotId && rowWeekKey === targetWeekKey;
                             
        if (matchesId || matchesTriplet) {
          if (foundRow === -1) {
            foundRow = i + 1;
          } else {
            duplicateRows.push(i + 1);
          }
        }
      }
      
      var rowValues = [
        postData.booking.id,
        postData.booking.slotId,
        postData.booking.userId,
        postData.booking.userName || "",
        postData.booking.weekKey,
        postData.booking.status,
        postData.booking.validatedBy || "",
        postData.booking.validatedAt || ""
      ];
      
      if (foundRow !== -1) {
        sheet.getRange(foundRow, 1, 1, 8).setValues([rowValues]);
      } else {
        sheet.appendRow(rowValues);
      }
      
      // Supprimer les doublons en partant de la fin pour conserver les bons index
      for (var d = duplicateRows.length - 1; d >= 0; d--) {
        sheet.deleteRow(duplicateRows[d]);
      }

      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }
  
  if (action === 'deleteBooking') {
    try {
      var sheet = getOrCreateSheet("Bookings", ["id", "slotId", "userId", "userName", "weekKey", "status", "validatedBy", "validatedAt"]);
      var data = sheet.getDataRange().getValues();
      var deletedCount = 0;
      
      // On parcourt à l'envers pour pouvoir supprimer plusieurs lignes sans décalage d'index
      for (var i = data.length - 1; i >= 1; i--) {
        var rowId = data[i][0] ? data[i][0].toString() : "";
        var rowSlotId = data[i][1] ? data[i][1].toString() : "";
        var rowUserId = data[i][2] ? data[i][2].toString() : "";
        var rowWeekKey = data[i][4] ? data[i][4].toString() : "";
        
        var matchesId = postData.id && rowId === postData.id.toString();
        var matchesTriplet = postData.userId && postData.slotId && postData.weekKey && 
                             rowUserId === postData.userId.toString() && 
                             rowSlotId === postData.slotId.toString() && 
                             rowWeekKey === postData.weekKey.toString();
                             
        if (matchesId || matchesTriplet) {
          sheet.deleteRow(i + 1);
          deletedCount++;
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, deletedCount: deletedCount }))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }
  
  if (action === 'toggleWeekUnavailable') {
    try {
      var sheet = getOrCreateSheet("Indisponibilites", ["userId", "weekKey"]);
      var data = sheet.getDataRange().getValues();
      var foundRow = -1;
      for (var i = 1; i < data.length; i++) {
        if (data[i][0].toString() === postData.userId.toString() && data[i][1].toString() === postData.weekKey.toString()) {
          foundRow = i + 1;
          break;
        }
      }
      
      if (postData.isUnavailable) {
        if (foundRow === -1) {
          sheet.appendRow([postData.userId, postData.weekKey]);
        }
      } else {
        if (foundRow !== -1) {
          sheet.deleteRow(foundRow);
        }
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }
  
  if (action === 'syncEventAttendance') {
    try {
      var sheet = getOrCreateSheet("PresencesEvenements", ["userId", "eventId", "present"]);
      var data = sheet.getDataRange().getValues();
      var foundRow = -1;
      for (var i = 1; i < data.length; i++) {
        if (data[i][0].toString() === postData.attendance.userId.toString() && data[i][1].toString() === postData.attendance.eventId.toString()) {
          foundRow = i + 1;
          break;
        }
      }
      
      if (foundRow !== -1) {
        sheet.getRange(foundRow, 3).setValue(postData.attendance.present);
      } else {
        sheet.appendRow([postData.attendance.userId, postData.attendance.eventId, postData.attendance.present]);
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true }))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (action === 'changePassword') {
    try {
      var userId = postData.userId ? postData.userId.toString().trim() : "";
      var oldPassword = postData.oldPassword ? postData.oldPassword.toString().trim() : "";
      var newPassword = postData.newPassword ? postData.newPassword.toString().trim() : "";

      if (!userId || !oldPassword || !newPassword) {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Tous les champs sont requis." }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      if (newPassword.length < 4) {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Le nouveau mot de passe doit comporter au moins 4 caractères." }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
      var data = sheet.getDataRange().getValues();
      var foundRow = -1;

      for (var i = 1; i < data.length; i++) {
        var rowId = data[i][0] ? data[i][0].toString().trim() : "";
        var rowPass = data[i][3] ? data[i][3].toString().trim() : "";

        if (rowId === userId) {
          if (!passwordMatches(rowId, rowPass, oldPassword)) {
            return ContentService.createTextOutput(JSON.stringify({ success: false, message: "L'ancien mot de passe est incorrect." }))
              .setMimeType(ContentService.MimeType.JSON);
          }
          foundRow = i + 1;
          break;
        }
      }

      if (foundRow !== -1) {
        var newHash;
        try {
          newHash = hashPassword(userId, newPassword);
        } catch (hashErr) {
          return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Service momentanément indisponible, réessayez dans quelques minutes." }))
            .setMimeType(ContentService.MimeType.JSON);
        }
        sheet.getRange(foundRow, 4).setValue(newHash); // Colonne D (empreinte du mot de passe)
        return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Votre mot de passe a été modifié avec succès !" }))
          .setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Utilisateur non trouvé." }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (action === 'updateUserProject') {
    try {
      var userId = postData.userId ? postData.userId.toString().trim() : "";
      var pIds = postData.projectIds;
      var projectIdsStr = "";
      if (Array.isArray(pIds)) {
        projectIdsStr = pIds.filter(function(n) { return n !== null && n !== undefined && !isNaN(n); }).join(', ');
      } else if (pIds !== undefined && pIds !== null && pIds !== "") {
        projectIdsStr = pIds.toString().trim();
      }

      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
      var data = sheet.getDataRange().getValues();
      var foundRow = -1;

      for (var i = 1; i < data.length; i++) {
        var rowId = data[i][0] ? data[i][0].toString().trim() : "";
        if (rowId === userId) {
          foundRow = i + 1;
          break;
        }
      }

      if (foundRow !== -1) {
        sheet.getRange(foundRow, 6).setValue(projectIdsStr); // Colonne F (projectIds)
        return ContentService.createTextOutput(JSON.stringify({ 
          success: true, 
          message: "Projet mis à jour avec succès !",
          projectIds: projectIdsStr
        })).setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({ 
          success: false, 
          message: "Utilisateur non trouvé." 
        })).setMimeType(ContentService.MimeType.JSON);
      }
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (action === 'requestResetCode') {
    try {
      var loginInput = postData.login ? postData.login.toString().trim().toLowerCase() : "";
      if (!loginInput) {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Veuillez saisir votre identifiant." }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
      var data = sheet.getDataRange().getValues();
      var foundUser = null;

      for (var i = 1; i < data.length; i++) {
        var rowId = data[i][0] ? data[i][0].toString().trim().toLowerCase() : "";
        var rowLogin = data[i][2] ? data[i][2].toString().trim().toLowerCase() : "";
        if (rowId === loginInput || rowLogin === loginInput) {
          foundUser = {
            row: i + 1,
            name: data[i][1] ? data[i][1].toString().trim() : "Membre",
            login: rowLogin || rowId,
            email: data[i][6] ? data[i][6].toString().trim() : ""
          };
          break;
        }
      }

      if (!foundUser) {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Aucun compte trouvé avec cet identifiant." }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      if (!foundUser.email) {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Aucune adresse e-mail rattachée à ce compte dans le Google Sheet (colonne G)." }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      // Génération d'un code OTP à 6 chiffres
      var code = Math.floor(100000 + Math.random() * 900000).toString();
      
      // Stockage en cache pour 15 minutes (900s)
      var cache = CacheService.getScriptCache();
      cache.put("reset_code_" + foundUser.login, code, 900);

      // Masquage de l'email pour l'affichage (ex: s***l@gmail.com)
      var emailParts = foundUser.email.split("@");
      var maskedLocal = emailParts[0].length > 2 
        ? emailParts[0][0] + "***" + emailParts[0][emailParts[0].length - 1] 
        : emailParts[0][0] + "***";
      var maskedEmail = maskedLocal + "@" + (emailParts[1] || "");

      // Envoi du mail avec le code
      var sujet = "🔑 Code de réinitialisation Phoenix Planning";
      var messageTexte = "Bonjour " + foundUser.name + ",\n\nVotre code de réinitialisation de mot de passe est : " + code + "\n\nCe code est valable 15 minutes.\n\nL'équipe Phoenix Égalité des Chances";
      var messageHtml = "<div style='font-family:Arial,sans-serif;padding:20px;max-width:500px;margin:0 auto;border:1px solid #eee;border-radius:10px;'>" +
        "<h2 style='color:#FF6B00;margin-top:0;'>Réinitialisation de mot de passe</h2>" +
        "<p>Bonjour <strong>" + foundUser.name + "</strong>,</p>" +
        "<p>Voici votre code de vérification à 6 chiffres pour définir votre nouveau mot de passe :</p>" +
        "<div style='background:#1A103C;color:#FF6B00;font-size:28px;font-weight:bold;letter-spacing:6px;padding:15px;text-align:center;border-radius:8px;margin:20px 0;'>" + code + "</div>" +
        "<p style='font-size:12px;color:#666;'>Ce code expire dans 15 minutes. Si vous n'avez pas demandé ce changement, vous pouvez ignorer ce message.</p>" +
        "<hr style='border:none;border-top:1px solid #eee;margin:20px 0;'/>" +
        "<p style='font-size:12px;color:#999;margin:0;'>Phoenix Égalité des Chances</p>" +
        "</div>";

      try {
        GmailApp.sendEmail(foundUser.email, sujet, messageTexte, { htmlBody: messageHtml, name: "Phoenix Planning" });
      } catch (e1) {
        MailApp.sendEmail({ to: foundUser.email, subject: sujet, body: messageTexte, htmlBody: messageHtml, name: "Phoenix Planning" });
      }

      return ContentService.createTextOutput(JSON.stringify({ 
        success: true, 
        message: "Code envoyé par e-mail avec succès !",
        maskedEmail: maskedEmail
      })).setMimeType(ContentService.MimeType.JSON);

    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  if (action === 'confirmResetPassword') {
    try {
      var loginInput = postData.login ? postData.login.toString().trim().toLowerCase() : "";
      var inputCode = postData.code ? postData.code.toString().trim() : "";
      var newPassword = postData.newPassword ? postData.newPassword.toString().trim() : "";

      if (!loginInput || !inputCode || !newPassword) {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Tous les champs sont requis." }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      if (newPassword.length < 4) {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Le mot de passe doit comporter au moins 4 caractères." }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      // Vérification du code temporaire en cache
      var cache = CacheService.getScriptCache();
      var savedCode = cache.get("reset_code_" + loginInput);

      if (!savedCode || savedCode !== inputCode) {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Code de vérification incorrect ou expiré. Veuillez refaire une demande." }))
          .setMimeType(ContentService.MimeType.JSON);
      }

      // Recherche et mise à jour dans le Google Sheet
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
      var data = sheet.getDataRange().getValues();
      var foundRow = -1;

      for (var i = 1; i < data.length; i++) {
        var rowId = data[i][0] ? data[i][0].toString().trim().toLowerCase() : "";
        var rowLogin = data[i][2] ? data[i][2].toString().trim().toLowerCase() : "";
        if (rowId === loginInput || rowLogin === loginInput) {
          foundRow = i + 1;
          break;
        }
      }

      if (foundRow !== -1) {
        var resetHash;
        try {
          resetHash = hashPassword(data[foundRow - 1][0].toString().trim(), newPassword);
        } catch (hashErr) {
          return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Service momentanément indisponible, réessayez dans quelques minutes." }))
            .setMimeType(ContentService.MimeType.JSON);
        }
        sheet.getRange(foundRow, 4).setValue(resetHash); // Colonne D (empreinte du mot de passe)
        cache.remove("reset_code_" + loginInput); // Suppression du code une fois utilisé
        return ContentService.createTextOutput(JSON.stringify({ success: true, message: "Votre mot de passe a été réinitialisé avec succès !" }))
          .setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Utilisateur non trouvé." }))
          .setMimeType(ContentService.MimeType.JSON);
      }
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }


  
  // Par défaut, c'est l'action de login existante
  var login = postData.login ? postData.login.toString().trim() : "";
  var password = postData.password ? postData.password.toString().trim() : "";
  
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var data = sheet.getDataRange().getValues();
  
  for (var i = 1; i < data.length; i++) {
    var sheetLogin = data[i][2] ? data[i][2].toString().trim() : "";
    var sheetPass = data[i][3] ? data[i][3].toString().trim() : "";
    
    if (sheetLogin === login && passwordMatches(data[i][0], sheetPass, password)) {
      if (!isHashedPassword(sheetPass)) protegerMotDePasseLigne(sheet, i + 1);
      var rawProjects = data[i][5] ? data[i][5].toString() : "";
      var projectIds = rawProjects
        .split(',')
        .map(function(item) { return parseInt(item.trim(), 10); })
        .filter(function(num) { return !isNaN(num); });

      var user = {
        id: data[i][0].toString(),
        name: data[i][1].toString(),
        login: sheetLogin,
        role: data[i][4].toString(),
        projectIds: projectIds
      };
      if (user.role === 'bureau' && siteGuardianId() === user.id) user.isGuardian = true;
      try {
        user.token = createSessionToken(user.id);
      } catch (tokenErr) {
        // Sans jeton, la connexion reste possible : seules les actions de vote demanderont de se reconnecter.
      }
      return ContentService.createTextOutput(JSON.stringify({ success: true, user: user }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }
  
  return ContentService.createTextOutput(JSON.stringify({ success: false, message: "Identifiants incorrects" }))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==========================================
// 3. FONCTIONS UTILITAIRES INTERNES
// ==========================================

// Récupère ou crée une feuille avec des en-têtes si elle n'existe pas
function getOrCreateSheet(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
  }
  return sheet;
}

// ==========================================
// Stockage générique "SiteContent" (clé -> JSON) : pôles, membres du Bureau,
// documents, événements... Une ligne par clé, valeur en JSON dans la colonne B.
// ==========================================

function getSiteContentInternal(key) {
  var sheet = getOrCreateSheet("SiteContent", ["key", "value", "updatedAt"]);
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (data[i][0] && data[i][0].toString() === key) {
      try {
        return JSON.parse(data[i][1]);
      } catch (err) {
        return null;
      }
    }
  }
  return null;
}

function saveSiteContentInternal(key, value) {
  var sheet = getOrCreateSheet("SiteContent", ["key", "value", "updatedAt"]);
  var data = sheet.getDataRange().getValues();
  var json = JSON.stringify(value);
  var now = new Date().toISOString();

  for (var i = 1; i < data.length; i++) {
    if (data[i][0] && data[i][0].toString() === key) {
      sheet.getRange(i + 1, 2).setValue(json);
      sheet.getRange(i + 1, 3).setValue(now);
      return;
    }
  }
  sheet.appendRow([key, json, now]);
}

// Lit la liste actuelle sous "key", remplace (ou ajoute) l'élément dont l'id
// correspond à entryId, puis réécrit la liste complète. Doit être appelé sous
// verrou (voir action "updateSiteContentEntry" dans doPost) pour être atomique.
function updateSiteContentEntryInternal(key, entryId, entry) {
  var list = getSiteContentInternal(key);
  if (!Array.isArray(list)) list = [];

  var found = false;
  for (var i = 0; i < list.length; i++) {
    if (list[i] && list[i].id === entryId) {
      list[i] = entry;
      found = true;
      break;
    }
  }
  if (!found) list.push(entry);

  saveSiteContentInternal(key, list);
  return list;
}

// Fonction interne pour lire toutes les tables de planning
function getPlanningDataInternal() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  
  // 1. Lire les bookings (avec déduplication)
  var bookingsMap = {};
  var sheetBookings = getOrCreateSheet("Bookings", ["id", "slotId", "userId", "userName", "weekKey", "status", "validatedBy", "validatedAt"]);
  var dataBookings = sheetBookings.getDataRange().getValues();
  for (var i = 1; i < dataBookings.length; i++) {
    if (dataBookings[i][0]) {
      var item = {
        id: dataBookings[i][0].toString(),
        slotId: dataBookings[i][1].toString(),
        userId: dataBookings[i][2].toString(),
        userName: dataBookings[i][3].toString(),
        weekKey: dataBookings[i][4].toString(),
        status: dataBookings[i][5].toString(),
        validatedBy: dataBookings[i][6] ? dataBookings[i][6].toString() : undefined,
        validatedAt: dataBookings[i][7] ? dataBookings[i][7].toString() : undefined
      };
      
      var key = item.userId + "_" + item.slotId + "_" + item.weekKey;
      var existing = bookingsMap[key];
      // Si déjà existant, privilégier le statut confirmé ou validé
      if (!existing || item.status === 'confirme' || item.status === 'absent') {
        bookingsMap[key] = item;
      }
    }
  }
  var bookings = [];
  for (var k in bookingsMap) {
    bookings.push(bookingsMap[k]);
  }
  
  // 2. Lire les indisponibilités
  var unavailableWeeks = [];
  var sheetIndisp = getOrCreateSheet("Indisponibilites", ["userId", "weekKey"]);
  var dataIndisp = sheetIndisp.getDataRange().getValues();
  for (var i = 1; i < dataIndisp.length; i++) {
    if (dataIndisp[i][0] && dataIndisp[i][1]) {
      unavailableWeeks.push(dataIndisp[i][0].toString() + "-" + dataIndisp[i][1].toString());
    }
  }
  
  // 3. Lire les présences événements
  var eventAttendance = [];
  var sheetEvent = getOrCreateSheet("PresencesEvenements", ["userId", "eventId", "present"]);
  var dataEvent = sheetEvent.getDataRange().getValues();
  for (var i = 1; i < dataEvent.length; i++) {
    if (dataEvent[i][0] && dataEvent[i][1]) {
      eventAttendance.push({
        userId: dataEvent[i][0].toString(),
        eventId: dataEvent[i][1].toString(),
        present: dataEvent[i][2] === true || dataEvent[i][2] === "true" || dataEvent[i][2] === "VRAI"
      });
    }
  }
  
  return {
    success: true,
    bookings: bookings,
    unavailableWeeks: unavailableWeeks,
    eventAttendance: eventAttendance,
    sessionChanges: readSessionChanges()
  };
}

// ==========================================
// VOTE DU TUTEUR DU MOIS
// Onglets : Votes, VoteCandidats, TuteurDuMois (créés automatiquement).
// Les candidats sont choisis par le Bureau pour chaque vote (en général 5, sans plafond imposé). Par défaut personne n'est candidat.
// Le vote est ouvert les 7 derniers jours du mois (heure de Paris). Le "mois de référence" est le mois en
// cours à partir de l'ouverture, puis le mois précédent jusqu'à l'ouverture suivante : le Bureau peut ainsi
// lire le décompte et publier le gagnant début du mois suivant.
// Le rôle d'un demandeur est toujours relu dans la première feuille du Sheet, jamais pris dans la requête.
// ==========================================

// ----- Jeton de session -----
// À la connexion, le script remet un jeton signé (HMAC-SHA256) lié à l'identifiant, valable 12 heures.
// Les actions de vote exigent ce jeton : connaître un identifiant ne suffit plus pour agir à sa place.
// Le secret de signature est créé automatiquement au premier usage et gardé dans les propriétés du script.
var SESSION_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

function nowMs() {
  return new Date().getTime();
}

function getSessionSecret() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('SESSION_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('SESSION_SECRET', secret);
  }
  return secret;
}

function hmacHex(value) {
  return bytesToHex(Utilities.computeHmacSha256Signature(value, getSessionSecret()));
}

function createSessionToken(userId) {
  var expiresAt = String(nowMs() + SESSION_TOKEN_TTL_MS);
  return expiresAt + '.' + hmacHex(String(userId) + '.' + expiresAt);
}

function verifySessionToken(userId, token) {
  if (typeof token !== 'string' || userId === null || userId === undefined) return false;
  var dot = token.indexOf('.');
  if (dot < 1) return false;
  var expiresAt = token.substr(0, dot);
  if (!/^[0-9]+$/.test(expiresAt) || parseInt(expiresAt, 10) < nowMs()) return false;
  var expected = hmacHex(String(userId) + '.' + expiresAt);
  var given = token.substr(dot + 1);
  if (given.length !== expected.length) return false;
  var diff = 0;
  for (var i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

// ==========================================
// MOTS DE PASSE : STOCKÉS SOUS FORME D'EMPREINTE
// ==========================================
// La colonne D du Sheet ne contient plus le mot de passe mais une empreinte « h1$ + 64 caractères », calculée avec
// l'identifiant du membre et un secret gardé dans les propriétés du script (jamais dans le Sheet). Toute personne qui
// ouvre le fichier ne peut donc plus lire les mots de passe. Un mot de passe encore en clair reste accepté, puis est
// remplacé par son empreinte dès la première connexion réussie ou dès l'envoi du mail d'accès.
// Si la propriété PASSWORD_PEPPER est supprimée, toutes les empreintes deviennent inutilisables : il faut alors
// réinitialiser les mots de passe (case « Envoyé » + nouveau mot de passe temporaire en colonne D).
var PASSWORD_HASH_PATTERN = /^h1\$[0-9a-f]{64}$/;

function bytesToHex(bytes) {
  var hex = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

function getPasswordPepper() {
  var props = PropertiesService.getScriptProperties();
  var pepper = props.getProperty('PASSWORD_PEPPER');
  if (!pepper) {
    pepper = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('PASSWORD_PEPPER', pepper);
  }
  return pepper;
}

function isHashedPassword(stored) {
  return PASSWORD_HASH_PATTERN.test(String(stored));
}

function hashPassword(userId, password) {
  var signature = Utilities.computeHmacSha256Signature(String(userId) + ':' + String(password), getPasswordPepper());
  return 'h1$' + bytesToHex(signature);
}

function safeEquals(a, b) {
  a = String(a);
  b = String(b);
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Vrai si `given` est le mot de passe du membre `userId` dont la cellule contient `stored` (empreinte ou clair).
function passwordMatches(userId, stored, given) {
  if (!given) return false;
  stored = String(stored);
  if (isHashedPassword(stored)) {
    try {
      return safeEquals(stored, hashPassword(userId, given));
    } catch (err) {
      return false;
    }
  }
  return stored !== '' && safeEquals(stored, given);
}

// Remplace le mot de passe en clair de la ligne par son empreinte. Ne fait rien si c'est déjà une empreinte
// et ne lève jamais d'erreur : au pire le mot de passe reste en clair jusqu'à la prochaine tentative.
function protegerMotDePasseLigne(sheet, row) {
  try {
    var id = sheet.getRange(row, 1).getValue();
    var mdp = sheet.getRange(row, 4).getValue();
    if (mdp === '' || mdp === null || isHashedPassword(mdp)) return false;
    sheet.getRange(row, 4).setValue(hashPassword(id, String(mdp).trim()));
    return true;
  } catch (err) {
    Logger.log('Impossible de protéger le mot de passe de la ligne ' + row + ' : ' + err.toString());
    return false;
  }
}

var VOTE_SHEETS = {
  votes: { name: 'Votes', headers: ['monthKey', 'voterId', 'candidateId', 'updatedAt'] },
  candidates: { name: 'VoteCandidats', headers: ['monthKey', 'userId'] },
  winners: { name: 'TuteurDuMois', headers: ['monthKey', 'userId', 'publishedAt'] },
  profiles: { name: 'FichesNommes', headers: ['monthKey', 'userId', 'displayName', 'accomplishments', 'stats', 'photoFileId', 'updatedAt', 'quote'], textColumns: 'C:H' },
  // Dates du vote d'un mois choisies par le Bureau ; un mois absent garde ses 7 derniers jours.
  dates: { name: 'DatesVote', headers: ['monthKey', 'opensOn', 'closesOn', 'updatedBy', 'updatedAt'], textColumns: 'B:C' }
};

function todayKeyParis() {
  return Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
}

function pad2(n) {
  return (n < 10 ? '0' : '') + n;
}

// month : 1 à 12
function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function dateKey(year, month, day) {
  return year + '-' + pad2(month) + '-' + pad2(day);
}

// Mois décalé de `delta` mois : monthShift('2026-12', 1) === '2027-01'.
function monthShift(monthKey, delta) {
  var y = parseInt(monthKey.substr(0, 4), 10);
  var m = parseInt(monthKey.substr(5, 2), 10) - 1 + delta;
  y += Math.floor(m / 12);
  m = ((m % 12) + 12) % 12;
  return y + '-' + pad2(m + 1);
}

// Dates par défaut du vote d'un mois : ses 7 derniers jours.
function defaultVoteDates(monthKey) {
  var y = parseInt(monthKey.substr(0, 4), 10);
  var m = parseInt(monthKey.substr(5, 2), 10);
  var last = daysInMonth(y, m);
  return { opensOn: dateKey(y, m, last - 6), closesOn: dateKey(y, m, last) };
}

// Dates du vote d'un mois : celles choisies par le Bureau (feuille DatesVote), sinon les 7 derniers jours.
function voteDatesFor(monthKey, overrides) {
  var o = overrides && overrides[monthKey];
  return o ? { opensOn: o.opensOn, closesOn: o.closesOn } : defaultVoteDates(monthKey);
}

// overrides : { '2026-11': { opensOn, closesOn } }. Le vote d'un mois peut se prolonger sur le mois suivant.
function voteWindowFor(todayKey, overrides) {
  var cur = todayKey.substr(0, 7);
  var prev = monthShift(cur, -1);
  var next = monthShift(cur, 1);
  var p = voteDatesFor(prev, overrides);
  var c = voteDatesFor(cur, overrides);
  var n = voteDatesFor(next, overrides);
  function win(monthKey, dates, selectionMonthKey, isOpen, nextOpensOn) {
    return { monthKey: monthKey, selectionMonthKey: selectionMonthKey, isOpen: isOpen,
      opensOn: dates.opensOn, closesOn: dates.closesOn, nextOpensOn: nextOpensOn };
  }
  // Vote du mois précédent prolongé jusqu'à aujourd'hui.
  if (todayKey >= p.opensOn && todayKey <= p.closesOn) return win(prev, p, prev, true, c.opensOn);
  if (todayKey >= c.opensOn && todayKey <= c.closesOn) return win(cur, c, cur, true, n.opensOn);
  // Vote du mois en cours déjà fermé (fermeture avancée) : le Bureau prépare celui du mois suivant.
  if (todayKey > c.closesOn) return win(cur, c, next, false, n.opensOn);
  // Vote fermé : le Bureau prépare déjà le prochain (le mois en cours), alors que le décompte et la
  // publication portent encore sur le mois précédent.
  return win(prev, p, cur, false, c.opensOn);
}

function isRealDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  var y = parseInt(value.substr(0, 4), 10);
  var m = parseInt(value.substr(5, 2), 10);
  var d = parseInt(value.substr(8, 2), 10);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

// Dates choisies par le Bureau, par mois. Une ligne illisible est ignorée (le mois garde ses dates par défaut).
function readVoteDateOverrides(rows) {
  var out = {};
  for (var i = 0; i < rows.length; i++) {
    var monthKey = normalizeMonthKey(rows[i].cells[0]);
    var opensOn = sessionDateText(rows[i].cells[1]);
    var closesOn = sessionDateText(rows[i].cells[2]);
    if (isRealDateKey(opensOn) && isRealDateKey(closesOn) && opensOn <= closesOn) out[monthKey] = { opensOn: opensOn, closesOn: closesOn };
  }
  return out;
}

// Google Sheets peut convertir "2026-10" en date : on accepte les deux formes.
function normalizeMonthKey(value) {
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return Utilities.formatDate(value, 'Europe/Paris', 'yyyy-MM');
  }
  return String(value);
}

function getVoteSheet(def) {
  var existed = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(def.name) !== null;
  var sheet = getOrCreateSheet(def.name, def.headers);
  if (!existed) {
    sheet.getRange('A:A').setNumberFormat('@');
    // Textes libres (nom, JSON...) : sans ce format, « =... » deviendrait une formule et « 12/03 » une date.
    if (def.textColumns) sheet.getRange(def.textColumns).setNumberFormat('@');
  }
  return sheet;
}

// Renvoie les lignes de données (sans l'en-tête) avec leur numéro de ligne dans la feuille.
function readVoteRows(sheet) {
  var values = sheet.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    if (values[i][0] === '' || values[i][0] === null) continue;
    rows.push({ sheetRow: i + 1, cells: values[i] });
  }
  return rows;
}

function readVoteUsers() {
  var data = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0].getDataRange().getValues();
  var users = [];
  for (var i = 1; i < data.length; i++) {
    if (data[i][0] !== '' && data[i][0] !== null && data[i][1]) {
      users.push({
        id: data[i][0].toString(),
        name: data[i][1].toString(),
        role: data[i][4] ? data[i][4].toString() : 'tuteur'
      });
    }
  }
  return users;
}

function findVoteUser(users, id) {
  if (id === null || id === undefined) return null;
  var wanted = String(id);
  for (var i = 0; i < users.length; i++) {
    if (users[i].id === wanted) return users[i];
  }
  return null;
}

function voteFail(code, message) {
  return { success: false, code: code, message: message };
}

function handleVoteAction(action, postData) {
  if (action !== 'getVoteData' && action !== 'castVote' && action !== 'withdrawVote' && action !== 'setVoteCandidate' && action !== 'publishWinner'
      && action !== 'saveNomineeProfile' && action !== 'uploadNomineePhoto' && action !== 'removeNomineePhoto' && action !== 'setVoteDates') {
    return null;
  }
  var claimedId = (action === 'castVote' || action === 'withdrawVote') ? postData.voterId : postData.requesterId;
  var authenticated = false;
  try {
    authenticated = verifySessionToken(claimedId, postData.token);
  } catch (authErr) {
    authenticated = false;
  }
  if (!authenticated) {
    return voteFail('unauthenticated', 'Votre session doit être renouvelée. Reconnectez-vous pour continuer.');
  }
  var isWrite = action !== 'getVoteData';
  var lock = isWrite ? LockService.getScriptLock() : null;
  try {
    if (lock) lock.waitLock(15000);
    var sheets = {
      votes: getVoteSheet(VOTE_SHEETS.votes),
      candidates: getVoteSheet(VOTE_SHEETS.candidates),
      winners: getVoteSheet(VOTE_SHEETS.winners),
      profiles: getVoteSheet(VOTE_SHEETS.profiles),
      dates: getVoteSheet(VOTE_SHEETS.dates)
    };
    var users = readVoteUsers();
    var overrides = readVoteDateOverrides(readVoteRows(sheets.dates));
    var win = voteWindowFor(todayKeyParis(), overrides);
    var candidateRows = readVoteRows(sheets.candidates);
    // eligibleIds : candidats du vote de référence (votes, décompte, gagnant).
    // selectionIds : candidats du vote que le Bureau prépare (le même quand le vote est ouvert).
    var eligibleIds = readCandidateIds(candidateRows, win.monthKey, users);
    var selectionIds = readCandidateIds(candidateRows, win.selectionMonthKey, users);
    var ctx = { users: users, win: win, sheets: sheets, eligibleIds: eligibleIds, selectionIds: selectionIds, overrides: overrides };

    if (action === 'getVoteData') return voteGetData(ctx, postData);
    if (action === 'castVote') return voteCast(ctx, postData);
    if (action === 'withdrawVote') return voteWithdraw(ctx, postData);
    if (action === 'setVoteCandidate') return voteSetCandidate(ctx, postData);
    if (action === 'saveNomineeProfile') return nomineeSave(ctx, postData);
    if (action === 'uploadNomineePhoto') return nomineeUploadPhoto(ctx, postData);
    if (action === 'removeNomineePhoto') return nomineeRemovePhoto(ctx, postData);
    if (action === 'setVoteDates') return voteSetDates(ctx, postData);
    return votePublishWinner(ctx, postData);
  } catch (err) {
    return voteFail('error', err.toString());
  } finally {
    if (lock) lock.releaseLock();
  }
}

// Identifiants des candidats d'un mois, dans l'ordre de la feuille des utilisateurs (comptes inconnus ignorés).
function readCandidateIds(rows, monthKey, users) {
  var chosen = {};
  for (var i = 0; i < rows.length; i++) {
    if (normalizeMonthKey(rows[i].cells[0]) === monthKey) chosen[String(rows[i].cells[1])] = true;
  }
  var ids = [];
  for (var u = 0; u < users.length; u++) {
    if (chosen[users[u].id]) ids.push(users[u].id);
  }
  return ids;
}

function voteIsBureau(ctx, requesterId) {
  var requester = findVoteUser(ctx.users, requesterId);
  return !!requester && requester.role === 'bureau';
}

function voteGetData(ctx, postData) {
  var requester = findVoteUser(ctx.users, postData.requesterId);
  if (!requester) return voteFail('unknown_user', 'Compte introuvable.');

  var profileRows = readVoteRows(ctx.sheets.profiles);
  var profiles = nomineeProfilesFor(profileRows, ctx.win.monthKey, ctx.eligibleIds);
  var candidates = [];
  for (var i = 0; i < ctx.users.length; i++) {
    if (ctx.eligibleIds.indexOf(ctx.users[i].id) !== -1) {
      candidates.push({ id: ctx.users[i].id, name: ctx.users[i].name, profile: profiles[ctx.users[i].id] || null });
    }
  }

  var counts = {};
  var myVote = null;
  var voteRows = readVoteRows(ctx.sheets.votes);
  for (var v = 0; v < voteRows.length; v++) {
    var cells = voteRows[v].cells;
    if (normalizeMonthKey(cells[0]) !== ctx.win.monthKey) continue;
    var voterId = String(cells[1]);
    var candidateId = String(cells[2]);
    if (ctx.eligibleIds.indexOf(candidateId) === -1) continue;
    counts[candidateId] = (counts[candidateId] || 0) + 1;
    if (voterId === requester.id) myVote = candidateId;
  }

  var winner = null;
  var winnerRows = readVoteRows(ctx.sheets.winners);
  for (var w = 0; w < winnerRows.length; w++) {
    if (normalizeMonthKey(winnerRows[w].cells[0]) === ctx.win.monthKey) {
      var winnerUser = findVoteUser(ctx.users, winnerRows[w].cells[1]);
      // Un gagnant retiré des candidats depuis sa publication n'est plus affiché.
      if (winnerUser && ctx.eligibleIds.indexOf(winnerUser.id) !== -1) winner = { userId: winnerUser.id, name: winnerUser.name };
    }
  }

  var result = {
    success: true,
    monthKey: ctx.win.monthKey,
    isOpen: ctx.win.isOpen,
    opensOn: ctx.win.opensOn,
    closesOn: ctx.win.closesOn,
    nextOpensOn: ctx.win.nextOpensOn,
    candidates: candidates,
    myVote: myVote,
    winner: winner
  };

  if (requester.role === 'bureau') {
    var countList = candidates.map(function(c) {
      return { userId: c.id, name: c.name, count: counts[c.id] || 0 };
    });
    countList.sort(function(a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    var selectionProfiles = nomineeProfilesFor(profileRows, ctx.win.selectionMonthKey, ctx.selectionIds);
    result.bureau = {
      counts: countList,
      selectionMonthKey: ctx.win.selectionMonthKey,
      voteDates: voteEditableDates(ctx),
      members: ctx.users.map(function(u) {
        var selected = ctx.selectionIds.indexOf(u.id) !== -1;
        return { id: u.id, name: u.name, selected: selected, profile: selected ? (selectionProfiles[u.id] || null) : null };
      })
    };
  }
  return result;
}

function voteCast(ctx, postData) {
  var voter = findVoteUser(ctx.users, postData.voterId);
  if (!voter) return voteFail('unknown_voter', 'Compte introuvable.');
  if (!ctx.win.isOpen) {
    return voteFail('closed', 'Le vote est fermé. Prochaine ouverture le ' + ctx.win.nextOpensOn + '.');
  }
  var candidateId = String(postData.candidateId);
  if (candidateId === voter.id) return voteFail('self', 'Vous ne pouvez pas voter pour vous-même.');
  if (ctx.eligibleIds.indexOf(candidateId) === -1) {
    return voteFail('not_eligible', "Ce membre n'est pas candidat ce mois-ci.");
  }

  var sheet = ctx.sheets.votes;
  var rows = readVoteRows(sheet);
  var now = new Date().toISOString();
  for (var i = 0; i < rows.length; i++) {
    if (normalizeMonthKey(rows[i].cells[0]) === ctx.win.monthKey && String(rows[i].cells[1]) === voter.id) {
      sheet.getRange(rows[i].sheetRow, 3).setValue(candidateId);
      sheet.getRange(rows[i].sheetRow, 4).setValue(now);
      return { success: true };
    }
  }
  sheet.appendRow([ctx.win.monthKey, voter.id, candidateId, now]);
  return { success: true };
}

// Retire le vote de l'électeur pour le mois de référence. Réussit aussi quand il n'avait pas voté.
function voteWithdraw(ctx, postData) {
  var voter = findVoteUser(ctx.users, postData.voterId);
  if (!voter) return voteFail('unknown_voter', 'Compte introuvable.');
  if (!ctx.win.isOpen) {
    return voteFail('closed', 'Le vote est fermé. Prochaine ouverture le ' + ctx.win.nextOpensOn + '.');
  }
  var sheet = ctx.sheets.votes;
  var rows = readVoteRows(sheet);
  // De bas en haut : supprimer une ligne décale les suivantes. Couvre aussi d'éventuels doublons saisis à la main.
  for (var i = rows.length - 1; i >= 0; i--) {
    if (normalizeMonthKey(rows[i].cells[0]) === ctx.win.monthKey && String(rows[i].cells[1]) === voter.id) {
      sheet.deleteRow(rows[i].sheetRow);
    }
  }
  return { success: true };
}

// Ajoute ou retire un candidat pour le vote en préparation (selectionMonthKey). Aucun plafond : 5 est l'usage, pas une règle.
function voteSetCandidate(ctx, postData) {
  if (!voteIsBureau(ctx, postData.requesterId)) return voteFail('forbidden', 'Action réservée au Bureau.');
  if (postData.selected !== true && postData.selected !== false) {
    return voteFail('bad_request', 'Requête invalide.');
  }
  var target = findVoteUser(ctx.users, postData.userId);
  if (!target) return voteFail('unknown_user', 'Compte introuvable.');

  var sheet = ctx.sheets.candidates;
  var rows = readVoteRows(sheet);
  var alreadyThere = false;
  // De bas en haut : supprimer une ligne décale les suivantes. Couvre aussi d'éventuels doublons saisis à la main.
  for (var i = rows.length - 1; i >= 0; i--) {
    if (normalizeMonthKey(rows[i].cells[0]) === ctx.win.selectionMonthKey && String(rows[i].cells[1]) === target.id) {
      alreadyThere = true;
      if (!postData.selected) sheet.deleteRow(rows[i].sheetRow);
    }
  }
  if (postData.selected && !alreadyThere) sheet.appendRow([ctx.win.selectionMonthKey, target.id]);
  if (!postData.selected) nomineeDeleteProfile(ctx, target.id);
  return { success: true };
}

// Mois dont le Bureau peut changer les dates : le vote de référence (pour le rouvrir ou le prolonger) et celui qu'il prépare.
function voteEditableDates(ctx) {
  var months = [ctx.win.monthKey];
  if (ctx.win.selectionMonthKey !== ctx.win.monthKey) months.push(ctx.win.selectionMonthKey);
  return months.map(function(monthKey) {
    var dates = voteDatesFor(monthKey, ctx.overrides);
    return { monthKey: monthKey, opensOn: dates.opensOn, closesOn: dates.closesOn, custom: !!ctx.overrides[monthKey] };
  });
}

function frenchDay(key) {
  return key.substr(8, 2) + '/' + key.substr(5, 2) + '/' + key.substr(0, 4);
}

// Le Bureau choisit l'ouverture et la fermeture du vote d'un mois, ou revient aux 7 derniers jours (reset).
function voteSetDates(ctx, postData) {
  if (!voteIsBureau(ctx, postData.requesterId)) return voteFail('forbidden', 'Action réservée au Bureau.');
  var monthKey = String(postData.monthKey || '');
  if (monthKey !== ctx.win.monthKey && monthKey !== ctx.win.selectionMonthKey) {
    return voteFail('bad_request', 'Seules les dates du vote en cours ou du prochain vote peuvent être changées.');
  }
  var sheet = ctx.sheets.dates;
  var rows = readVoteRows(sheet);
  var existing = [];
  for (var i = 0; i < rows.length; i++) {
    if (normalizeMonthKey(rows[i].cells[0]) === monthKey) existing.push(rows[i].sheetRow);
  }
  var now = new Date(nowMs()).toISOString();
  if (postData.reset === true) {
    // De bas en haut : supprimer une ligne décale les suivantes.
    for (var r = existing.length - 1; r >= 0; r--) sheet.deleteRow(existing[r]);
    return { success: true };
  }
  var opensOn = postData.opensOn;
  var closesOn = postData.closesOn;
  if (!isRealDateKey(opensOn) || !isRealDateKey(closesOn)) return voteFail('bad_request', 'Dates invalides.');
  if (opensOn > closesOn) return voteFail('bad_request', "La fermeture doit être le même jour que l'ouverture ou après.");
  if (opensOn.substr(0, 7) !== monthKey) return voteFail('bad_request', "Le vote d'un mois doit s'ouvrir pendant ce mois.");
  var prev = voteDatesFor(monthShift(monthKey, -1), ctx.overrides);
  var next = voteDatesFor(monthShift(monthKey, 1), ctx.overrides);
  if (opensOn <= prev.closesOn) {
    return voteFail('overlap', "Le vote précédent n'est fermé que le " + frenchDay(prev.closesOn) + " : ouvrez celui-ci après.");
  }
  if (closesOn >= next.opensOn) {
    return voteFail('overlap', "Le vote suivant s'ouvre le " + frenchDay(next.opensOn) + ' : fermez celui-ci avant.');
  }
  if (existing.length > 0) {
    var row = existing[existing.length - 1];
    sheet.getRange(row, 2).setValue(opensOn);
    sheet.getRange(row, 3).setValue(closesOn);
    sheet.getRange(row, 4).setValue(String(postData.requesterId));
    sheet.getRange(row, 5).setValue(now);
    for (var d = existing.length - 2; d >= 0; d--) sheet.deleteRow(existing[d]);
  } else {
    sheet.appendRow([monthKey, opensOn, closesOn, String(postData.requesterId), now]);
  }
  return { success: true };
}

function votePublishWinner(ctx, postData) {
  if (!voteIsBureau(ctx, postData.requesterId)) return voteFail('forbidden', 'Action réservée au Bureau.');
  var sheet = ctx.sheets.winners;
  var rows = readVoteRows(sheet);
  var existingRow = -1;
  for (var i = 0; i < rows.length; i++) {
    if (normalizeMonthKey(rows[i].cells[0]) === ctx.win.monthKey) existingRow = rows[i].sheetRow;
  }

  if (postData.userId === null || postData.userId === undefined) {
    if (existingRow !== -1) sheet.deleteRow(existingRow);
    return { success: true };
  }
  var target = findVoteUser(ctx.users, postData.userId);
  if (!target) return voteFail('unknown_user', 'Compte introuvable.');
  if (ctx.eligibleIds.indexOf(target.id) === -1) {
    return voteFail('not_eligible', "Ce membre n'est pas candidat ce mois-ci.");
  }
  var publishedAt = new Date().toISOString();
  if (existingRow !== -1) {
    sheet.getRange(existingRow, 2).setValue(target.id);
    sheet.getRange(existingRow, 3).setValue(publishedAt);
  } else {
    sheet.appendRow([ctx.win.monthKey, target.id, publishedAt]);
  }
  return { success: true };
}

// ==========================================
// FICHES DES NOMMÉS AU TUTEUR DU MOIS
// ==========================================
// Le Bureau remplit une fiche par nommé du vote qu'il prépare (selectionMonthKey) : nom affiché, accomplissements,
// stats et photo. Les photos vont dans un dossier Drive privé, jamais partagé ; le site les lit par le script.
// La page publique (doGet getNominees) ne montre que les fiches avec photo du mois le plus récent qui en a, sans
// jamais renvoyer l'identifiant d'un compte.
var NOMINEE_PHOTO_FOLDER = 'Phoenix - Photos nommés';
var NOMINEE_PHOTO_MAX = 1500000;
var NOMINEE_LIMITS = { name: 60, items: 12, item: 160, stats: 8, statText: 30, quote: 350 };

function nomineeSlug(name) {
  var map = { 'à': 'a', 'â': 'a', 'ä': 'a', 'á': 'a', 'ã': 'a', 'ç': 'c', 'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',
    'î': 'i', 'ï': 'i', 'í': 'i', 'ì': 'i', 'ô': 'o', 'ö': 'o', 'ó': 'o', 'ò': 'o', 'õ': 'o', 'ù': 'u', 'û': 'u', 'ü': 'u',
    'ú': 'u', 'ÿ': 'y', 'ñ': 'n', 'œ': 'oe', 'æ': 'ae' };
  var lower = String(name || '').toLowerCase();
  var out = '';
  for (var i = 0; i < lower.length; i++) {
    var ch = lower.charAt(i);
    out += map.hasOwnProperty(ch) ? map[ch] : ch;
  }
  out = out.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return out || 'nomme';
}

function parseJsonList(value) {
  try {
    var parsed = JSON.parse(String(value || '[]'));
    return Object.prototype.toString.call(parsed) === '[object Array]' ? parsed : [];
  } catch (e) {
    return [];
  }
}

// Fiches d'un mois (dans l'ordre de la feuille), avec leur ligne dans la feuille.
function readNomineeProfiles(rows, monthKey) {
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var c = rows[i].cells;
    if (normalizeMonthKey(c[0]) !== monthKey) continue;
    list.push({
      sheetRow: rows[i].sheetRow,
      userId: String(c[1]),
      displayName: String(c[2] || ''),
      accomplishments: parseJsonList(c[3]),
      stats: parseJsonList(c[4]),
      photoFileId: c[5] ? String(c[5]) : '',
      updatedAt: String(c[6] || ''),
      // Colonne ajoutée après coup : absente des fiches plus anciennes.
      quote: c[7] === null || c[7] === undefined ? '' : String(c[7])
    });
  }
  return list;
}

// Ajoute un slug à chaque fiche ; un doublon du même mois reçoit -2, -3...
function withNomineeSlugs(list) {
  var used = {};
  for (var i = 0; i < list.length; i++) {
    var base = nomineeSlug(list[i].displayName);
    var slug = base;
    var n = 2;
    while (used[slug]) slug = base + '-' + (n++);
    used[slug] = true;
    list[i].slug = slug;
  }
  return list;
}

function publicNomineeProfile(p) {
  return { displayName: p.displayName, slug: p.slug, accomplishments: p.accomplishments, stats: p.stats, photoId: p.photoFileId || null, updatedAt: p.updatedAt, quote: p.quote || '' };
}

// Fiches des candidats d'un mois, indexées par identifiant de compte (pour l'espace membre).
function nomineeProfilesFor(rows, monthKey, candidateIds) {
  var list = readNomineeProfiles(rows, monthKey).filter(function(p) { return candidateIds.indexOf(p.userId) !== -1; });
  withNomineeSlugs(list);
  var byId = {};
  for (var i = 0; i < list.length; i++) byId[list[i].userId] = publicNomineeProfile(list[i]);
  return byId;
}

function trashNomineePhoto(fileId) {
  if (!fileId) return;
  try {
    DriveApp.getFileById(fileId).setTrashed(true);
  } catch (e) {
    // Déjà supprimée à la main : rien à faire.
  }
}

// Le dossier est retrouvé par son identifiant, jamais par son nom : un dossier du même nom partagé par quelqu'un
// d'autre ne doit pas recevoir les photos.
function getNomineePhotoFolder() {
  return getPrivateFolder('NOMINEE_PHOTO_FOLDER_ID', NOMINEE_PHOTO_FOLDER);
}

function getPrivateFolder(propertyKey, folderName) {
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty(propertyKey);
  if (savedId) {
    try {
      var saved = DriveApp.getFolderById(savedId);
      if (!saved.isTrashed()) return saved;
    } catch (e) {
      // Dossier supprimé : on en crée un nouveau.
    }
  }
  var folder = DriveApp.createFolder(folderName);
  props.setProperty(propertyKey, folder.getId());
  return folder;
}

// Contrôles communs aux écritures : Bureau, membre connu et candidat du vote en préparation.
function nomineeTarget(ctx, postData) {
  if (!voteIsBureau(ctx, postData.requesterId)) return { error: voteFail('forbidden', 'Action réservée au Bureau.') };
  var target = findVoteUser(ctx.users, postData.userId);
  if (!target) return { error: voteFail('unknown_user', 'Compte introuvable.') };
  if (ctx.selectionIds.indexOf(target.id) === -1) {
    return { error: voteFail('not_candidate', "Ce membre n'est pas nommé pour le vote en préparation.") };
  }
  var existing = null;
  var list = readNomineeProfiles(readVoteRows(ctx.sheets.profiles), ctx.win.selectionMonthKey);
  for (var i = 0; i < list.length; i++) {
    if (list[i].userId === target.id) existing = list[i];
  }
  return { target: target, existing: existing };
}

function writeNomineeProfile(ctx, target, existing, fields) {
  var sheet = ctx.sheets.profiles;
  // Onglet créé avant la citation : on ajoute l'en-tête et le format texte de la colonne H.
  if (sheet.getRange(1, 8).getValue() !== 'quote') {
    sheet.getRange(1, 8).setValue('quote');
    sheet.getRange('H:H').setNumberFormat('@');
  }
  var row = [ctx.win.selectionMonthKey, target.id, fields.displayName, JSON.stringify(fields.accomplishments),
    JSON.stringify(fields.stats), fields.photoFileId || '', new Date(nowMs()).toISOString(), fields.quote || ''];
  if (existing) {
    for (var c = 0; c < row.length; c++) ctx.sheets.profiles.getRange(existing.sheetRow, c + 1).setValue(row[c]);
  } else {
    ctx.sheets.profiles.appendRow(row);
  }
}

function cleanNomineeFields(postData) {
  var name = typeof postData.displayName === 'string' ? postData.displayName.trim() : '';
  if (!name || name.length > NOMINEE_LIMITS.name) return { error: 'Le nom affiché doit faire entre 1 et ' + NOMINEE_LIMITS.name + ' caractères.' };
  var rawItems = postData.accomplishments;
  if (Object.prototype.toString.call(rawItems) !== '[object Array]') return { error: 'Requête invalide.' };
  var items = [];
  for (var i = 0; i < rawItems.length; i++) {
    var item = String(rawItems[i] === null || rawItems[i] === undefined ? '' : rawItems[i]).trim();
    if (!item) continue;
    if (item.length > NOMINEE_LIMITS.item) return { error: 'Un accomplissement fait au plus ' + NOMINEE_LIMITS.item + ' caractères.' };
    items.push(item);
  }
  if (items.length > NOMINEE_LIMITS.items) return { error: 'Au plus ' + NOMINEE_LIMITS.items + ' accomplissements.' };
  var rawStats = postData.stats;
  if (Object.prototype.toString.call(rawStats) !== '[object Array]') return { error: 'Requête invalide.' };
  var stats = [];
  for (var s = 0; s < rawStats.length; s++) {
    var st = rawStats[s] || {};
    var label = String(st.label === null || st.label === undefined ? '' : st.label).trim();
    var value = String(st.value === null || st.value === undefined ? '' : st.value).trim();
    if (!label && !value) continue;
    if (!label || !value || label.length > NOMINEE_LIMITS.statText || value.length > NOMINEE_LIMITS.statText) {
      return { error: 'Chaque stat a un libellé et une valeur de 1 à ' + NOMINEE_LIMITS.statText + ' caractères.' };
    }
    stats.push({ label: label, value: value });
  }
  if (stats.length > NOMINEE_LIMITS.stats) return { error: 'Au plus ' + NOMINEE_LIMITS.stats + ' stats.' };
  var rawQuote = postData.quote;
  if (rawQuote !== undefined && rawQuote !== null && typeof rawQuote !== 'string') return { error: 'Requête invalide.' };
  var quote = rawQuote ? rawQuote.trim() : '';
  if (quote.length > NOMINEE_LIMITS.quote) return { error: 'La citation fait au plus ' + NOMINEE_LIMITS.quote + ' caractères.' };
  return { displayName: name, accomplishments: items, stats: stats, quote: quote };
}

function nomineeSave(ctx, postData) {
  var t = nomineeTarget(ctx, postData);
  if (t.error) return t.error;
  var fields = cleanNomineeFields(postData);
  if (fields.error) return voteFail('bad_request', fields.error);
  fields.photoFileId = t.existing ? t.existing.photoFileId : '';
  writeNomineeProfile(ctx, t.target, t.existing, fields);
  return { success: true };
}

function nomineeUploadPhoto(ctx, postData) {
  var t = nomineeTarget(ctx, postData);
  if (t.error) return t.error;
  var decoded = decodeJpegUpload(postData.data);
  if (decoded.error) return decoded.error;
  var bytes = decoded.bytes;
  var blob = Utilities.newBlob(bytes, 'image/jpeg', 'nomme-' + ctx.win.selectionMonthKey + '-' + t.target.id + '.jpg');
  var file = getNomineePhotoFolder().createFile(blob);
  var existing = t.existing;
  var fields = existing
    ? { displayName: existing.displayName, accomplishments: existing.accomplishments, stats: existing.stats, quote: existing.quote }
    : { displayName: t.target.name, accomplishments: [], stats: [], quote: '' };
  fields.photoFileId = file.getId();
  writeNomineeProfile(ctx, t.target, existing, fields);
  if (existing) trashNomineePhoto(existing.photoFileId);
  return { success: true, photoId: file.getId() };
}

// Photo envoyée par l'espace membre : base64 d'un JPEG, 1,5 Mo au plus.
function decodeJpegUpload(raw) {
  var data = typeof raw === 'string' ? raw.replace(/^data:image\/jpeg;base64,/, '') : '';
  if (data.length > NOMINEE_PHOTO_MAX) return { error: voteFail('too_large', 'La photo est trop lourde.') };
  if (!data || !/^[A-Za-z0-9+\/]+={0,2}$/.test(data)) return { error: voteFail('bad_request', 'Photo illisible.') };
  var bytes = Utilities.base64Decode(data);
  if (bytes.length < 4 || (bytes[0] & 255) !== 0xFF || (bytes[1] & 255) !== 0xD8) return { error: voteFail('bad_request', 'La photo doit être une image JPEG.') };
  return { bytes: bytes };
}

function nomineeRemovePhoto(ctx, postData) {
  var t = nomineeTarget(ctx, postData);
  if (t.error) return t.error;
  if (!t.existing || !t.existing.photoFileId) return { success: true };
  var e = t.existing;
  writeNomineeProfile(ctx, t.target, e, { displayName: e.displayName, accomplishments: e.accomplishments, stats: e.stats, quote: e.quote, photoFileId: '' });
  trashNomineePhoto(e.photoFileId);
  return { success: true };
}

// Appelé quand le Bureau décoche un nommé : sa fiche du vote en préparation disparaît, la photo va à la corbeille.
function nomineeDeleteProfile(ctx, userId) {
  var list = readNomineeProfiles(readVoteRows(ctx.sheets.profiles), ctx.win.selectionMonthKey);
  for (var i = list.length - 1; i >= 0; i--) {
    if (list[i].userId !== userId) continue;
    ctx.sheets.profiles.deleteRow(list[i].sheetRow);
    trashNomineePhoto(list[i].photoFileId);
  }
}

// Lignes d'un onglet sans le créer : une lecture publique ne doit rien écrire dans le Sheet.
function readVoteRowsIfAny(def) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(def.name);
  return sheet ? readVoteRows(sheet) : [];
}

function nomineePhotoUsable(fileId) {
  if (!fileId) return false;
  try {
    return !DriveApp.getFileById(fileId).isTrashed();
  } catch (e) {
    return false;
  }
}

function getPublicNominees() {
  var users = readVoteUsers();
  var candidateRows = readVoteRowsIfAny(VOTE_SHEETS.candidates);
  var profileRows = readVoteRowsIfAny(VOTE_SHEETS.profiles);
  var months = {};
  for (var i = 0; i < profileRows.length; i++) months[normalizeMonthKey(profileRows[i].cells[0])] = true;
  // Un mois n'est montré qu'une fois son vote ouvert : avant, le Bureau prépare encore la liste.
  var overrides = readVoteDateOverrides(readVoteRowsIfAny(VOTE_SHEETS.dates));
  var lastOpened = voteWindowFor(todayKeyParis(), overrides).monthKey;
  var keys = Object.keys(months).sort().reverse();
  for (var k = 0; k < keys.length; k++) {
    var monthKey = keys[k];
    if (monthKey > lastOpened) continue;
    var candidateIds = readCandidateIds(candidateRows, monthKey, users);
    // Slugs calculés sur toutes les fiches des candidats, comme dans l'espace membre, avant d'écarter celles sans photo.
    var list = withNomineeSlugs(readNomineeProfiles(profileRows, monthKey).filter(function(p) {
      return candidateIds.indexOf(p.userId) !== -1;
    })).filter(function(p) {
      return nomineePhotoUsable(p.photoFileId);
    });
    if (list.length === 0) continue;
    var winnerId = null;
    var winnerRows = readVoteRowsIfAny(VOTE_SHEETS.winners);
    for (var w = 0; w < winnerRows.length; w++) {
      if (normalizeMonthKey(winnerRows[w].cells[0]) === monthKey) winnerId = String(winnerRows[w].cells[1]);
    }
    // Ordre de la feuille des utilisateurs, gagnant en premier.
    var order = {};
    for (var u = 0; u < users.length; u++) order[users[u].id] = u;
    list.sort(function(a, b) {
      if ((a.userId === winnerId) !== (b.userId === winnerId)) return a.userId === winnerId ? -1 : 1;
      return order[a.userId] - order[b.userId];
    });
    var dates = voteDatesFor(monthKey, overrides);
    return {
      success: true,
      monthKey: monthKey,
      opensOn: dates.opensOn,
      closesOn: dates.closesOn,
      nominees: list.map(function(p) {
        var out = publicNomineeProfile(p);
        out.isWinner = p.userId === winnerId;
        return out;
      })
    };
  }
  return { success: true, monthKey: null, nominees: [] };
}

// Image publique : photo d'une fiche de nommé, photo d'un article publié ou couverture d'un réel enregistré.
// Tout autre fichier du Drive est refusé, même si quelqu'un devine son identifiant.
function getPublicImage(fileId) {
  var id = String(fileId || '');
  var notFound = { success: false, code: 'not_found', message: 'Photo introuvable.' };
  if (!id) return notFound;
  var rows = readVoteRowsIfAny(VOTE_SHEETS.profiles);
  var known = false;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].cells[5] || '') === id) known = true;
  }
  if (!known) known = publicNewsImageIds()[id] === true;
  if (!known || !nomineePhotoUsable(id)) return notFound;
  var blob = DriveApp.getFileById(id).getBlob();
  return { success: true, mimeType: 'image/jpeg', data: Utilities.base64Encode(blob.getBytes()) };
}

// ==========================================
// ACTUALITÉS DU SITE
// ==========================================
// Le Bureau et les membres qu'il autorise (onglet Publieurs) publient des articles depuis l'espace membre. Un article
// non publié n'est visible que dans l'espace membre ; publié, il apparaît sur la page Actualités du site public.
// Le slug et la date de publication sont fixés à la première publication et ne changent plus : les liens partagés
// restent valables même si le titre change.
var NEWS_SHEETS = {
  articles: { name: 'Actualites', headers: ['id', 'slug', 'title', 'body', 'coverFileId', 'photoFileIds', 'projectId', 'published', 'publishedAt', 'createdBy', 'updatedBy', 'updatedAt'], textColumns: 'A:L' },
  publishers: { name: 'Publieurs', headers: ['userId', 'grantedBy', 'grantedAt'], textColumns: 'A:C' },
  reels: { name: 'ReelsInstagram', headers: ['mediaId', 'shortcode', 'permalink', 'caption', 'timestamp', 'coverFileId', 'syncedAt'], textColumns: 'A:G' }
};
var NEWS_LIMITS = { title: 120, body: 5000, photos: 6, publicArticles: 60, reels: 8, igFetch: 25 };
var NEWS_ACTIONS = ['newsAccess', 'newsGetAdmin', 'newsSave', 'newsSetPublished', 'newsDelete', 'newsSetPublisher', 'newsUploadPhoto', 'newsRemovePhoto', 'newsGetPhoto'];

// Google Sheets peut convertir « 2026-11-12 » en date : on relit toujours une clé YYYY-MM-DD.
function newsDateKey(value) {
  if (Object.prototype.toString.call(value) === '[object Date]') return Utilities.formatDate(value, 'Europe/Paris', 'yyyy-MM-dd');
  var s = String(value === null || value === undefined ? '' : value);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.substr(0, 10) : '';
}

function readNewsArticles(rows) {
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var c = rows[i].cells;
    list.push({
      sheetRow: rows[i].sheetRow,
      id: String(c[0]),
      slug: String(c[1] || ''),
      title: String(c[2] === null || c[2] === undefined ? '' : c[2]),
      body: String(c[3] === null || c[3] === undefined ? '' : c[3]),
      coverFileId: c[4] ? String(c[4]) : '',
      photoFileIds: parseJsonList(c[5]).map(String),
      projectId: c[6] ? String(c[6]) : null,
      published: String(c[7]) === 'oui',
      publishedAt: newsDateKey(c[8]),
      createdBy: String(c[9] || ''),
      updatedBy: String(c[10] || ''),
      updatedAt: String(c[11] || '')
    });
  }
  return list;
}

function newsCanPublish(users, publisherRows, userId) {
  var user = findVoteUser(users, userId);
  if (!user) return false;
  if (user.role === 'bureau') return true;
  for (var i = 0; i < publisherRows.length; i++) {
    if (String(publisherRows[i].cells[0]) === user.id) return true;
  }
  return false;
}

function handleNewsAction(action, postData) {
  if (NEWS_ACTIONS.indexOf(action) === -1) return null;
  var authenticated = false;
  try {
    authenticated = verifySessionToken(postData.requesterId, postData.token);
  } catch (authErr) {
    authenticated = false;
  }
  if (!authenticated) return voteFail('unauthenticated', 'Votre session doit être renouvelée. Reconnectez-vous pour continuer.');
  var isWrite = action !== 'newsAccess' && action !== 'newsGetAdmin' && action !== 'newsGetPhoto';
  var lock = isWrite ? LockService.getScriptLock() : null;
  try {
    if (lock) lock.waitLock(15000);
    var users = readVoteUsers();
    var requester = findVoteUser(users, postData.requesterId);
    if (!requester) return voteFail('forbidden', 'Compte introuvable.');
    var publisherRows = readVoteRowsIfAny(NEWS_SHEETS.publishers);
    var canPublish = newsCanPublish(users, publisherRows, requester.id);
    var isBureau = requester.role === 'bureau';
    if (action === 'newsAccess') return { success: true, canPublish: canPublish, isBureau: isBureau };
    if (isWrite) clearPublicNewsCache();
    if (!canPublish) return voteFail('forbidden', "Vous n'avez pas accès aux actualités.");
    var ctx = { users: users, requester: requester, isBureau: isBureau, publisherRows: publisherRows, articles: getVoteSheet(NEWS_SHEETS.articles) };
    if (action === 'newsGetAdmin') return newsGetAdmin(ctx);
    if (action === 'newsSave') return newsSave(ctx, postData);
    if (action === 'newsSetPublished') return newsSetPublished(ctx, postData);
    if (action === 'newsDelete') return newsDelete(ctx, postData);
    if (action === 'newsSetPublisher') return newsSetPublisher(ctx, postData);
    if (action === 'newsUploadPhoto') return newsUploadPhoto(ctx, postData);
    if (action === 'newsGetPhoto') return newsGetPhoto(ctx, postData);
    return newsRemovePhoto(ctx, postData);
  } catch (err) {
    return voteFail('error', err.toString());
  } finally {
    if (lock) lock.releaseLock();
  }
}

function newsList(ctx) {
  return readNewsArticles(readVoteRows(ctx.articles));
}

function newsFind(ctx, id) {
  var list = newsList(ctx);
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === String(id)) return list[i];
  }
  return null;
}

function newsAdminArticle(ctx, a) {
  var editor = findVoteUser(ctx.users, a.updatedBy);
  return { id: a.id, slug: a.slug, title: a.title, body: a.body, coverId: a.coverFileId || null, photoIds: a.photoFileIds,
    projectId: a.projectId, published: a.published, publishedAt: a.publishedAt, updatedAt: a.updatedAt, updatedByName: editor ? editor.name : '' };
}

function newsGetAdmin(ctx) {
  var list = newsList(ctx);
  list.sort(function(a, b) { return a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0; });
  var out = { success: true, isBureau: ctx.isBureau, articles: list.map(function(a) { return newsAdminArticle(ctx, a); }) };
  if (ctx.isBureau) {
    out.members = ctx.users.map(function(u) {
      return { id: u.id, name: u.name, role: u.role, canPublish: newsCanPublish(ctx.users, ctx.publisherRows, u.id) };
    });
  }
  return out;
}

function writeNewsArticle(ctx, existing, a) {
  var row = [a.id, a.slug || '', a.title, a.body, a.coverFileId || '', JSON.stringify(a.photoFileIds || []), a.projectId || '',
    a.published ? 'oui' : 'non', a.publishedAt || '', a.createdBy, ctx.requester.id, new Date(nowMs()).toISOString()];
  if (existing) {
    for (var c = 0; c < row.length; c++) ctx.articles.getRange(existing.sheetRow, c + 1).setValue(row[c]);
  } else {
    ctx.articles.appendRow(row);
  }
}

function cleanNewsFields(postData) {
  if (typeof postData.title !== 'string') return { error: 'Requête invalide.' };
  var title = postData.title.trim();
  if (!title || title.length > NEWS_LIMITS.title) return { error: 'Le titre doit faire entre 1 et ' + NEWS_LIMITS.title + ' caractères.' };
  if (postData.body !== undefined && postData.body !== null && typeof postData.body !== 'string') return { error: 'Requête invalide.' };
  var body = postData.body ? postData.body.replace(/\r\n/g, '\n').trim() : '';
  if (body.length > NEWS_LIMITS.body) return { error: 'Le texte fait au plus ' + NEWS_LIMITS.body + ' caractères.' };
  var projectId = postData.projectId;
  if (projectId === undefined || projectId === null || projectId === '') {
    projectId = null;
  } else if (typeof projectId !== 'string' || !/^[a-z0-9-]{1,40}$/.test(projectId)) {
    return { error: 'Projet inconnu.' };
  }
  return { title: title, body: body, projectId: projectId };
}

function newsSave(ctx, postData) {
  var fields = cleanNewsFields(postData);
  if (fields.error) return voteFail('bad_request', fields.error);
  var existing = null;
  if (postData.id !== undefined && postData.id !== null && postData.id !== '') {
    existing = newsFind(ctx, postData.id);
    if (!existing) return voteFail('not_found', 'Article introuvable.');
  }
  var photos = existing ? existing.photoFileIds : [];
  // Ordre des photos choisi dans l'éditeur. Une liste périmée (photo ajoutée ou retirée ailleurs entre-temps) ne bloque
  // jamais l'enregistrement : on garde l'ordre demandé pour les photos encore là, puis les autres à la suite.
  if (postData.photoIds !== undefined) {
    if (Object.prototype.toString.call(postData.photoIds) !== '[object Array]') return voteFail('bad_request', 'Ordre des photos invalide.');
    var ordered = [];
    for (var i = 0; i < postData.photoIds.length; i++) {
      var pid = String(postData.photoIds[i]);
      if (photos.indexOf(pid) !== -1 && ordered.indexOf(pid) === -1) ordered.push(pid);
    }
    for (var j = 0; j < photos.length; j++) {
      if (ordered.indexOf(photos[j]) === -1) ordered.push(photos[j]);
    }
    photos = ordered;
  }
  var a = existing || { id: Utilities.getUuid(), slug: '', coverFileId: '', published: false, publishedAt: '', createdBy: ctx.requester.id };
  a.title = fields.title;
  a.body = fields.body;
  a.projectId = fields.projectId;
  a.photoFileIds = photos;
  writeNewsArticle(ctx, existing, a);
  return { success: true, id: a.id };
}

function newsUniqueSlug(ctx, article) {
  var taken = {};
  var list = newsList(ctx);
  for (var i = 0; i < list.length; i++) {
    if (list[i].id !== article.id && list[i].slug) taken[list[i].slug] = true;
  }
  var base = nomineeSlug(article.title);
  if (base === 'nomme') base = 'actu';
  var slug = base;
  var n = 2;
  while (taken[slug]) slug = base + '-' + (n++);
  return slug;
}

function newsSetPublished(ctx, postData) {
  var a = newsFind(ctx, postData.id);
  if (!a) return voteFail('not_found', 'Article introuvable.');
  if (postData.published === true) {
    if (!a.title || !a.body || !nomineePhotoUsable(a.coverFileId)) {
      return voteFail('incomplete', 'Pour publier, il faut un titre, un texte et une photo de couverture.');
    }
    if (!a.slug) a.slug = newsUniqueSlug(ctx, a);
    if (!a.publishedAt) a.publishedAt = todayKeyParis();
    a.published = true;
  } else {
    a.published = false;
  }
  writeNewsArticle(ctx, a, a);
  return { success: true, slug: a.slug };
}

function newsDelete(ctx, postData) {
  var a = newsFind(ctx, postData.id);
  if (!a) return voteFail('not_found', 'Article introuvable.');
  ctx.articles.deleteRow(a.sheetRow);
  trashNomineePhoto(a.coverFileId);
  for (var i = 0; i < a.photoFileIds.length; i++) trashNomineePhoto(a.photoFileIds[i]);
  return { success: true };
}

var NEWS_PHOTO_FOLDER = 'Phoenix - Photos actualités';

function newsUploadPhoto(ctx, postData) {
  var a = newsFind(ctx, postData.id);
  if (!a) return voteFail('not_found', 'Article introuvable.');
  var slot = postData.slot;
  if (slot !== 'cover' && slot !== 'gallery') return voteFail('bad_request', 'Requête invalide.');
  if (slot === 'gallery' && a.photoFileIds.length >= NEWS_LIMITS.photos) {
    return voteFail('too_many', 'Au plus ' + NEWS_LIMITS.photos + ' photos en plus de la couverture.');
  }
  var decoded = decodeJpegUpload(postData.data);
  if (decoded.error) return decoded.error;
  var blob = Utilities.newBlob(decoded.bytes, 'image/jpeg', 'actu-' + a.id + '-' + nowMs() + '.jpg');
  var file = getPrivateFolder('NEWS_PHOTO_FOLDER_ID', NEWS_PHOTO_FOLDER).createFile(blob);
  var previousCover = a.coverFileId;
  if (slot === 'cover') a.coverFileId = file.getId();
  else a.photoFileIds.push(file.getId());
  writeNewsArticle(ctx, a, a);
  if (slot === 'cover') trashNomineePhoto(previousCover);
  return { success: true, photoId: file.getId() };
}

function newsRemovePhoto(ctx, postData) {
  var a = newsFind(ctx, postData.id);
  if (!a) return voteFail('not_found', 'Article introuvable.');
  var photoId = String(postData.photoId || '');
  if (photoId && a.coverFileId === photoId && a.published) {
    return voteFail('bad_request', 'Un article en ligne garde sa photo de couverture : utilisez « Remplacer ».');
  }
  if (photoId && a.coverFileId === photoId) {
    a.coverFileId = '';
  } else if (photoId && a.photoFileIds.indexOf(photoId) !== -1) {
    a.photoFileIds.splice(a.photoFileIds.indexOf(photoId), 1);
  } else {
    return voteFail('not_found', 'Photo introuvable.');
  }
  writeNewsArticle(ctx, a, a);
  trashNomineePhoto(photoId);
  return { success: true };
}

// Photo d'un article pour l'espace membre, même non publié (la lecture publique refuse les brouillons).
function newsGetPhoto(ctx, postData) {
  var a = newsFind(ctx, postData.id);
  var photoId = String(postData.photoId || '');
  if (!a || !photoId || (a.coverFileId !== photoId && a.photoFileIds.indexOf(photoId) === -1) || !nomineePhotoUsable(photoId)) {
    return voteFail('not_found', 'Photo introuvable.');
  }
  return { success: true, data: Utilities.base64Encode(DriveApp.getFileById(photoId).getBlob().getBytes()) };
}

// Articles visibles sur le site : publiés et avec une couverture encore présente dans Drive.
function publicNewsArticles() {
  var list = readNewsArticles(readVoteRowsIfAny(NEWS_SHEETS.articles));
  var candidates = [];
  for (var i = 0; i < list.length; i++) {
    if (list[i].published && list[i].slug) candidates.push({ order: i, a: list[i] });
  }
  // Plus récent d'abord ; le même jour, le dernier publié dans la feuille passe devant.
  candidates.sort(function(x, y) {
    if (x.a.publishedAt !== y.a.publishedAt) return x.a.publishedAt < y.a.publishedAt ? 1 : -1;
    return y.order - x.order;
  });
  // Chaque vérification Drive coûte du temps : on s'arrête dès que la page est pleine.
  var out = [];
  for (var c = 0; c < candidates.length && out.length < NEWS_LIMITS.publicArticles; c++) {
    if (nomineePhotoUsable(candidates[c].a.coverFileId)) out.push(candidates[c].a);
  }
  return out;
}

function publicNewsReels() {
  var list = readReels(readVoteRowsIfAny(NEWS_SHEETS.reels)).filter(function(r) { return nomineePhotoUsable(r.coverFileId); });
  list.sort(function(a, b) { return a.timestamp < b.timestamp ? 1 : a.timestamp > b.timestamp ? -1 : 0; });
  return list.slice(0, NEWS_LIMITS.reels).map(function(r) {
    return { id: r.mediaId, shortcode: r.shortcode, permalink: r.permalink, caption: r.caption, timestamp: r.timestamp, coverId: r.coverFileId };
  });
}

function publicNewsImageIds() {
  var ids = {};
  var articles = readNewsArticles(readVoteRowsIfAny(NEWS_SHEETS.articles));
  for (var i = 0; i < articles.length; i++) {
    if (!articles[i].published) continue;
    ids[articles[i].coverFileId] = true;
    for (var p = 0; p < articles[i].photoFileIds.length; p++) ids[articles[i].photoFileIds[p]] = true;
  }
  var reels = readReels(readVoteRowsIfAny(NEWS_SHEETS.reels));
  for (var r = 0; r < reels.length; r++) ids[reels[r].coverFileId] = true;
  delete ids[''];
  return ids;
}

// Réponse publique gardée 10 minutes dans le cache du script (vidé à chaque écriture et après chaque synchro Instagram) :
// sans cela, chaque visiteur attendrait une vérification Drive par article. Les photos de galerie ne sont pas vérifiées
// une à une : une photo supprimée à la main n'est plus servie par getPublicImage et le site masque l'image cassée.
var PUBLIC_NEWS_CACHE_KEY = 'public-news';

function clearPublicNewsCache() {
  try {
    CacheService.getScriptCache().remove(PUBLIC_NEWS_CACHE_KEY);
  } catch (e) {
    // Cache indisponible : la prochaine lecture recalcule, sans gravité.
  }
}

function getPublicNews() {
  var cache = null;
  try {
    cache = CacheService.getScriptCache();
    var hit = cache.get(PUBLIC_NEWS_CACHE_KEY);
    if (hit) return JSON.parse(hit);
  } catch (e) {
    cache = null;
  }
  var articles = publicNewsArticles().map(function(a) {
    return { slug: a.slug, title: a.title, body: a.body, coverId: a.coverFileId, photoIds: a.photoFileIds,
      projectId: a.projectId, publishedAt: a.publishedAt };
  });
  var out = { success: true, articles: articles, reels: publicNewsReels() };
  if (cache) {
    try {
      cache.put(PUBLIC_NEWS_CACHE_KEY, JSON.stringify(out), 600);
    } catch (e) {
      // Réponse trop grosse pour le cache (100 Ko) : servie sans cache.
    }
  }
  return out;
}

// ==========================================
// RÉELS INSTAGRAM
// ==========================================
// Un déclencheur quotidien (créé une fois par installerSynchroInstagram) lit les 25 dernières publications du compte
// @phoenixedc et garde les vidéos (tout réel publié est une vidéo ; avec la connexion Instagram, media_product_type n'est
// pas fiable). Les adresses d'images d'Instagram expirent : la couverture est copiée dans un dossier Drive privé.
// La clé (propriété INSTAGRAM_TOKEN) vit 60 jours ; elle est renouvelée tous les 30 jours. Au moindre échec, rien n'est
// modifié et le message est noté dans la propriété INSTAGRAM_LAST_ERROR : le site garde les réels déjà enregistrés.
var INSTAGRAM_REEL_FOLDER = 'Phoenix - Couvertures réels';
var INSTAGRAM_REFRESH_EVERY_MS = 30 * 24 * 3600 * 1000;

function reelShortcode(permalink) {
  var m = /^https:\/\/(www\.)?instagram\.com\/(reel|reels|p)\/([A-Za-z0-9_-]+)/.exec(String(permalink || ''));
  return m ? m[3] : '';
}

// « 2026-11-20T10:00:00+0000 » (format d'Instagram) ou date convertie par Sheets : toujours relu en ISO.
function instagramTimestamp(value) {
  if (Object.prototype.toString.call(value) === '[object Date]') return value.toISOString();
  var d = new Date(String(value || '').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return isNaN(d.getTime()) ? '' : d.toISOString();
}

function readReels(rows) {
  return rows.map(function(row) {
    var c = row.cells;
    return { sheetRow: row.sheetRow, mediaId: String(c[0]), shortcode: String(c[1] || ''), permalink: String(c[2] || ''),
      caption: String(c[3] === null || c[3] === undefined ? '' : c[3]), timestamp: instagramTimestamp(c[4]), coverFileId: c[5] ? String(c[5]) : '' };
  });
}

function instagramGetJson(url) {
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  var data;
  try {
    data = JSON.parse(res.getContentText());
  } catch (e) {
    throw new Error("Réponse illisible d'Instagram (code " + res.getResponseCode() + ').');
  }
  if (res.getResponseCode() !== 200) {
    throw new Error('Instagram : ' + (data && data.error && data.error.message ? data.error.message : 'code ' + res.getResponseCode()));
  }
  return data;
}

// Une clé collée à la main (fin différente de celle notée) repart pour 30 jours : Instagram refuse de renouveler une clé
// de moins de 24 heures.
function refreshInstagramTokenIfDue(props, token) {
  var tail = token.slice(-8);
  var at = props.getProperty('INSTAGRAM_TOKEN_REFRESHED_AT');
  if (!at || props.getProperty('INSTAGRAM_TOKEN_TAIL') !== tail) {
    props.setProperty('INSTAGRAM_TOKEN_REFRESHED_AT', new Date(nowMs()).toISOString());
    props.setProperty('INSTAGRAM_TOKEN_TAIL', tail);
    return token;
  }
  if (nowMs() - new Date(at).getTime() < INSTAGRAM_REFRESH_EVERY_MS) return token;
  var data = instagramGetJson('https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=' + encodeURIComponent(token));
  if (!data || typeof data.access_token !== 'string' || !data.access_token) throw new Error('Renouvellement de la clé Instagram refusé.');
  props.setProperty('INSTAGRAM_TOKEN', data.access_token);
  props.setProperty('INSTAGRAM_TOKEN_REFRESHED_AT', new Date(nowMs()).toISOString());
  props.setProperty('INSTAGRAM_TOKEN_TAIL', data.access_token.slice(-8));
  return data.access_token;
}

function synchroInstagram() {
  var props = PropertiesService.getScriptProperties();
  var stamp = new Date(nowMs()).toISOString();
  var token = props.getProperty('INSTAGRAM_TOKEN');
  if (!token) {
    props.setProperty('INSTAGRAM_LAST_ERROR', stamp + ' : propriété INSTAGRAM_TOKEN absente.');
    return;
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    token = refreshInstagramTokenIfDue(props, token);
    var data = instagramGetJson('https://graph.instagram.com/me/media?fields=id,media_type,thumbnail_url,permalink,caption,timestamp&limit='
      + NEWS_LIMITS.igFetch + '&access_token=' + encodeURIComponent(token));
    if (!data || Object.prototype.toString.call(data.data) !== '[object Array]') throw new Error("Réponse inattendue d'Instagram.");
    var feed = data.data;
    var seen = {};
    var oldest = '';
    var videos = [];
    for (var i = 0; i < feed.length; i++) {
      var item = feed[i] || {};
      var ts = instagramTimestamp(item.timestamp);
      seen[String(item.id)] = true;
      if (ts && (!oldest || ts < oldest)) oldest = ts;
      var code = reelShortcode(item.permalink);
      if (item.media_type !== 'VIDEO' || !item.thumbnail_url || !code || !ts) continue;
      videos.push({ id: String(item.id), shortcode: code, permalink: String(item.permalink), caption: String(item.caption || ''), timestamp: ts, thumb: String(item.thumbnail_url) });
    }

    var sheet = getVoteSheet(NEWS_SHEETS.reels);
    var known = readReels(readVoteRows(sheet));
    var byId = {};
    for (var k = 0; k < known.length; k++) byId[known[k].mediaId] = known[k];

    // Couvertures des nouveaux réels téléchargées avant toute écriture : un échec ne laisse rien à moitié fait.
    var fresh = [];
    for (var v = 0; v < videos.length; v++) {
      if (byId[videos[v].id]) continue;
      var img = UrlFetchApp.fetch(videos[v].thumb, { muteHttpExceptions: true });
      if (img.getResponseCode() !== 200) throw new Error("Couverture d'un réel indisponible (code " + img.getResponseCode() + ').');
      fresh.push({ video: videos[v], blob: img.getBlob() });
    }

    // Légendes modifiées sur Instagram (avant les suppressions, qui décalent les lignes).
    for (var u = 0; u < videos.length; u++) {
      var row = byId[videos[u].id];
      if (row && row.caption !== videos[u].caption) sheet.getRange(row.sheetRow, 4).setValue(videos[u].caption);
    }

    // Une vidéo absente du fil a été supprimée sur Instagram si elle tombe dans la période lue.
    // Fil vide (compte changé, incident) : on ne supprime rien. Sans page suivante annoncée, le fil contient tout le compte.
    var full = !(data.paging && data.paging.next);
    var gone = feed.length === 0 ? [] : known.filter(function(r) { return !seen[r.mediaId] && (full || (oldest && r.timestamp >= oldest)); });
    gone.sort(function(a, b) { return b.sheetRow - a.sheetRow; });
    for (var g = 0; g < gone.length; g++) {
      sheet.deleteRow(gone[g].sheetRow);
      trashNomineePhoto(gone[g].coverFileId);
    }

    if (fresh.length) {
      var folder = getPrivateFolder('INSTAGRAM_REEL_FOLDER_ID', INSTAGRAM_REEL_FOLDER);
      for (var f = 0; f < fresh.length; f++) {
        var r = fresh[f].video;
        var file = folder.createFile(fresh[f].blob.setName('reel-' + r.id + '.jpg'));
        sheet.appendRow([r.id, r.shortcode, r.permalink, r.caption, r.timestamp, file.getId(), stamp]);
      }
    }
    props.setProperty('INSTAGRAM_LAST_ERROR', '');
    clearPublicNewsCache();
  } catch (err) {
    props.setProperty('INSTAGRAM_LAST_ERROR', stamp + ' : ' + (err && err.message ? err.message : String(err)));
  } finally {
    lock.releaseLock();
  }
}

/**
 * À exécuter UNE FOIS dans l'éditeur Apps Script, après avoir enregistré la clé dans la propriété INSTAGRAM_TOKEN :
 * crée le déclencheur qui récupère les réels chaque matin vers 6 h. Peut être relancée sans risque.
 */
function installerSynchroInstagram() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'synchroInstagram') ScriptApp.deleteTrigger(triggers[i]);
  }
  ScriptApp.newTrigger('synchroInstagram').timeBased().everyDays(1).atHour(6).create();
}

function newsSetPublisher(ctx, postData) {
  if (!ctx.isBureau) return voteFail('forbidden', 'Action réservée au Bureau.');
  var target = findVoteUser(ctx.users, postData.userId);
  if (!target) return voteFail('not_found', 'Compte introuvable.');
  if (target.role === 'bureau') return voteFail('bad_request', 'Le Bureau peut déjà publier.');
  var sheet = getVoteSheet(NEWS_SHEETS.publishers);
  var rows = readVoteRows(sheet);
  var present = [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].cells[0]) === target.id) present.push(rows[i].sheetRow);
  }
  if (postData.allowed === true) {
    if (present.length === 0) sheet.appendRow([target.id, ctx.requester.id, new Date(nowMs()).toISOString()]);
  } else {
    for (var r = present.length - 1; r >= 0; r--) sheet.deleteRow(present[r]);
  }
  return { success: true };
}

// ==========================================
// PRÉSENCE DES ENFANTS PAR PROJET
// ==========================================
// Les chefs de projet tiennent la liste des enfants de leur projet et font l'appel ; le Bureau voit tous les projets.
// Une séance est un créneau du planning (slotId, par exemple « slot-4-jeu ») pour une semaine (weekKey, « 2026-W44 »),
// comme pour les réservations des tuteurs : l'appel est rattaché à la séance, pas au projet seul.
// Seuls le prénom et l'initiale du nom sont enregistrés. Le rôle et les projets de l'appelant sont lus dans la première
// feuille du Sheet, jamais dans la requête, et le jeton de session est exigé comme pour le vote.
var CHILDREN_PROJECT_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
var CHILDREN_NAME_MAX = 40;
var CHILDREN_SHEETS = {
  children: { name: 'Enfants', headers: ['id', 'projectId', 'name', 'active', 'createdAt'] },
  attendance: { name: 'PresencesSeances', headers: ['projectId', 'slotId', 'weekKey', 'childId', 'present', 'markedBy', 'markedAt'] }
};

// Comptes de la première feuille avec les projets dont ils peuvent voir les enfants. Ces projets sont lus dans la colonne J
// (« Projets enfants », "4" ou "4, 7", parfois converti en nombre par Sheets), que seuls le Bureau et les chefs du projet
// remplissent, dans le Sheet ou depuis la page « Équipe » du site. On n'utilise
// volontairement pas la colonne F : chaque membre peut y changer son propre projet depuis « Mon compte ».
function readChildrenUsers() {
  var data = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0].getDataRange().getValues();
  var users = [];
  for (var i = 1; i < data.length; i++) {
    if (data[i][0] === '' || data[i][0] === null || !data[i][1]) continue;
    var projectIds = String(data[i][9] === null || data[i][9] === undefined ? '' : data[i][9])
      .split(',')
      .map(function(item) { return parseInt(item.trim(), 10); })
      .filter(function(num) { return !isNaN(num); });
    users.push({
      id: data[i][0].toString(),
      name: data[i][1].toString(),
      role: data[i][4] ? data[i][4].toString() : 'tuteur',
      projectIds: projectIds
    });
  }
  return users;
}

// Nettoie un texte saisi : espaces en trop retirés, caractères qui feraient lire le texte comme une formule par
// Google Sheets (= + - @) retirés en tête, coupé à `max` caractères.
function cleanFreeText(value, max) {
  var text = String(value === null || value === undefined ? '' : value).replace(/\s+/g, ' ').replace(/^[=+\-@\s]+/, '').trim();
  return text.substring(0, max).trim();
}

function cleanChildName(value) {
  return cleanFreeText(value, CHILDREN_NAME_MAX);
}

// Identifiant généré : commence par une lettre pour que Sheets ne le lise jamais comme un nombre (« 01234567 », « 12e45678 »).
function newRowId(prefix) {
  return prefix + Utilities.getUuid().replace(/-/g, '').substring(0, 7);
}

function newChildId() {
  return newRowId('k');
}

function getChildrenSheet() {
  var def = CHILDREN_SHEETS.children;
  var existed = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(def.name) !== null;
  var sheet = getOrCreateSheet(def.name, def.headers);
  if (!existed) {
    sheet.getRange('A:A').setNumberFormat('@');
    sheet.getRange('C:C').setNumberFormat('@');
  }
  return sheet;
}

function isTrueCell(value) {
  return value === true || String(value).toLowerCase() === 'true';
}

// Enfants actifs d'un projet, dans l'ordre de la feuille, à partir des lignes déjà lues.
function activeChildrenFromRows(rows, projectId) {
  var children = [];
  for (var i = 0; i < rows.length; i++) {
    var cells = rows[i].cells;
    if (String(cells[1]) === String(projectId) && isTrueCell(cells[3])) {
      children.push({ sheetRow: rows[i].sheetRow, id: String(cells[0]), name: String(cells[2]) });
    }
  }
  return children;
}

function readActiveChildren(sheet, projectId) {
  return activeChildrenFromRows(readVoteRows(sheet), projectId);
}

var SLOT_DAY_INDEX = { lun: 0, mar: 1, mer: 2, jeu: 3, ven: 4, sam: 5 };

// « slot-4-jeu » : projet 4, jeudi. Une séance ajoutée à une date garde ce format avec un suffixe (« slot-4-jeu-s1a2b3c4 »).
// Renvoie null pour tout autre format.
function parseSlotId(slotId) {
  var m = /^slot-(\d{1,2})-(lun|mar|mer|jeu|ven|sam)(?:-s[a-z0-9]{3,12})?$/.exec(String(slotId));
  return m ? { projectId: parseInt(m[1], 10), dayIndex: SLOT_DAY_INDEX[m[2]] } : null;
}

function formatUtcDateKey(d) {
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
}

// Semaine ISO d'un jour (même calcul que getWeekKey côté site) : "2026-W44".
function isoWeekKeyOfUtcDate(date) {
  var day = date.getUTCDay() || 7;
  var thursday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - day);
  var yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  var weekNo = Math.ceil(((thursday.getTime() - yearStart) / 86400000 + 1) / 7);
  return thursday.getUTCFullYear() + '-W' + pad2(weekNo);
}

// Lundi de la semaine, ou null si la clé n'est pas une vraie semaine (« 2025-W53 », « 2026-W54 »...).
function weekMondayUtc(weekKey) {
  var m = /^(\d{4})-W(\d{2})$/.exec(String(weekKey));
  if (!m) return null;
  var week = parseInt(m[2], 10);
  if (week < 1 || week > 53) return null;
  var jan4 = new Date(Date.UTC(parseInt(m[1], 10), 0, 4));
  var jan4Day = jan4.getUTCDay() || 7;
  var monday = new Date(jan4.getTime() + (-(jan4Day - 1) + (week - 1) * 7) * 86400000);
  return isoWeekKeyOfUtcDate(monday) === m[1] + '-W' + m[2] ? monday : null;
}

// Jour (yyyy-MM-dd) où a lieu la séance, ou null si la semaine ou le créneau est invalide.
function sessionDateKey(weekKey, slotId) {
  var monday = weekMondayUtc(weekKey);
  var slot = parseSlotId(slotId);
  if (!monday || !slot) return null;
  return formatUtcDateKey(new Date(monday.getTime() + slot.dayIndex * 86400000));
}

// Année scolaire (1er septembre au 31 août) qui contient le jour donné.
function schoolYearFor(todayKey) {
  var year = parseInt(todayKey.substr(0, 4), 10);
  var month = parseInt(todayKey.substr(5, 2), 10);
  var startYear = month >= 9 ? year : year - 1;
  return { label: startYear + '-' + (startYear + 1), start: startYear + '-09-01', end: (startYear + 1) + '-08-31' };
}

function percentOrNull(part, total) {
  return total > 0 ? Math.round(part / total * 100) : null;
}

function getAttendanceSheet() {
  var def = CHILDREN_SHEETS.attendance;
  var existed = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(def.name) !== null;
  var sheet = getOrCreateSheet(def.name, def.headers);
  if (!existed) {
    sheet.getRange('B:B').setNumberFormat('@');
    sheet.getRange('C:C').setNumberFormat('@');
    sheet.getRange('D:D').setNumberFormat('@');
  }
  return sheet;
}

// Lignes d'appel normalisées. `date` est le jour de la séance (vide si la ligne est invalide : elle n'est alors jamais comptée).
function readAttendanceRows(sheet) {
  return readVoteRows(sheet).map(function(r) {
    var slotId = String(r.cells[1]);
    var weekKey = String(r.cells[2]);
    return {
      sheetRow: r.sheetRow,
      projectId: String(r.cells[0]),
      slotId: slotId,
      weekKey: weekKey,
      date: sessionDateKey(weekKey, slotId) || '',
      childId: String(r.cells[3]),
      present: isTrueCell(r.cells[4])
    };
  });
}

// Projets où chaque enfant vient un nombre fixe de fois par semaine, et non à toutes les séances.
// St Gabriel : 2 fois (lundi et jeudi, ou mardi et vendredi, parfois un autre jour à la place).
var CHILDREN_WEEKLY_QUOTA = { 4: 2 };

function weeklyQuotaFor(projectId) {
  return projectId !== null && CHILDREN_WEEKLY_QUOTA[projectId] ? CHILDREN_WEEKLY_QUOTA[projectId] : null;
}

// Séances comptées et présences à partir de lignes d'appel (un ou plusieurs enfants).
// Sans quota, chaque séance avec appel compte. Avec un quota, semaine par semaine et enfant par enfant : on attend
// min(quota, séances avec appel) venues, et on compte max(venues attendues, venues réelles). Un enfant qui vient
// le mardi au lieu du lundi n'a donc aucune absence, et un enfant venu 3 fois reste à 100 %.
function countAttendance(rows, quota) {
  var weeks = {};
  for (var i = 0; i < rows.length; i++) {
    var key = rows[i].childId + '|' + rows[i].weekKey;
    var week = weeks[key] || (weeks[key] = { held: 0, present: 0 });
    week.held++;
    if (rows[i].present) week.present++;
  }
  var sessions = 0;
  var present = 0;
  Object.keys(weeks).forEach(function(key) {
    var w = weeks[key];
    var expected = quota ? Math.min(quota, w.held) : w.held;
    sessions += Math.max(expected, w.present);
    present += w.present;
  });
  return { sessions: sessions, present: present };
}

// Séances comptées et taux d'un projet sur l'année scolaire, enfants retirés compris.
function projectAttendanceStats(attendanceRows, projectId, year) {
  var sessions = {};
  var rows = [];
  for (var i = 0; i < attendanceRows.length; i++) {
    var r = attendanceRows[i];
    if (r.projectId !== String(projectId) || r.date === '' || r.date < year.start || r.date > year.end) continue;
    sessions[r.slotId + '|' + r.weekKey] = true;
    rows.push(r);
  }
  var counted = countAttendance(rows, weeklyQuotaFor(projectId));
  return { sessionCount: Object.keys(sessions).length, rate: percentOrNull(counted.present, counted.sessions) };
}

function handleChildrenAction(action, postData) {
  if (action !== 'getChildrenData' && action !== 'addChildren' && action !== 'removeChild' && action !== 'saveChildAttendance') {
    return null;
  }
  var authenticated = false;
  try {
    authenticated = verifySessionToken(postData.requesterId, postData.token);
  } catch (authErr) {
    authenticated = false;
  }
  if (!authenticated) {
    return voteFail('unauthenticated', 'Votre session doit être renouvelée. Reconnectez-vous pour continuer.');
  }
  var isWrite = action !== 'getChildrenData';
  var lock = isWrite ? LockService.getScriptLock() : null;
  try {
    if (lock) lock.waitLock(15000);
    var users = readChildrenUsers();
    var user = findVoteUser(users, postData.requesterId);
    if (!user) return voteFail('forbidden', "Compte introuvable.");
    var isManager = user.role === 'bureau' || user.role === 'chef_projet';
    // Un tuteur fait seulement l'appel des séances où il est inscrit : jamais la liste des enfants ni le bilan.
    var tutorSessions = null;
    if (!isManager) {
      if (action === 'addChildren' || action === 'removeChild') {
        return voteFail('forbidden', "Seuls les chefs de projet et le Bureau modifient la liste des enfants.");
      }
      tutorSessions = tutorBookedSessions(user.id);
    }
    var accessible = [];
    for (var p = 0; p < CHILDREN_PROJECT_IDS.length; p++) {
      var pid = CHILDREN_PROJECT_IDS[p];
      var allowed = tutorSessions !== null
        ? tutorSessions.some(function(s) { return s.projectId === pid; })
        : user.role === 'bureau' || user.projectIds.indexOf(pid) !== -1;
      if (allowed) accessible.push(pid);
    }
    var hasProject = postData.projectId !== undefined && postData.projectId !== null && postData.projectId !== '';
    var projectId = null;
    if (hasProject) {
      projectId = parseInt(postData.projectId, 10);
      if (isNaN(projectId) || CHILDREN_PROJECT_IDS.indexOf(projectId) === -1) return voteFail('invalid', 'Projet inconnu.');
      if (accessible.indexOf(projectId) === -1) return voteFail('forbidden', "Vous n'avez pas accès à ce projet.");
    } else if (action === 'getChildrenData') {
      projectId = accessible.length > 0 ? accessible[0] : null;
    } else {
      return voteFail('invalid', 'Projet manquant.');
    }
    var ctx = {
      user: user,
      accessible: accessible,
      projectId: projectId,
      tutorSessions: tutorSessions,
      sheets: { children: getChildrenSheet(), attendance: getAttendanceSheet() }
    };
    if (action === 'getChildrenData') return childrenGetData(ctx, postData);
    if (action === 'addChildren') return childrenAdd(ctx, postData);
    if (action === 'removeChild') return childrenRemove(ctx, postData);
    return childrenSaveAttendance(ctx, postData);
  } catch (err) {
    return voteFail('error', err.toString());
  } finally {
    if (lock) lock.releaseLock();
  }
}

// Séances (créneau + semaine) de l'année scolaire où un membre est inscrit et peut donc faire l'appel des enfants.
// Une inscription annulée, ou un membre marqué absent, ne compte pas. Les doublons d'une même inscription se
// résolvent comme dans getPlanningDataInternal : une ligne confirmée ou absente l'emporte.
function tutorBookedSessions(userId) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Bookings');
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  var byKey = {};
  for (var i = 1; i < values.length; i++) {
    if (!values[i][0] || String(values[i][2]) !== String(userId)) continue;
    var item = { slotId: String(values[i][1]), weekKey: String(values[i][4]), status: String(values[i][5]) };
    var key = item.slotId + '_' + item.weekKey;
    if (!byKey[key] || item.status === 'confirme' || item.status === 'absent') byKey[key] = item;
  }
  var year = schoolYearFor(todayKeyParis());
  var sessions = [];
  Object.keys(byKey).forEach(function(key) {
    var b = byKey[key];
    if (b.status !== 'prevu' && b.status !== 'confirme') return;
    var slot = parseSlotId(b.slotId);
    var date = slot ? sessionDateKey(b.weekKey, b.slotId) : null;
    if (!slot || date === null || date < year.start || date > year.end) return;
    sessions.push({ slotId: b.slotId, weekKey: b.weekKey, projectId: slot.projectId });
  });
  return sessions;
}

function tutorCanMark(ctx, slotId, weekKey) {
  return ctx.tutorSessions.some(function(s) { return s.slotId === slotId && s.weekKey === weekKey; });
}

var TUTOR_NOT_BOOKED = "Vous ne pouvez faire l'appel que des séances où vous êtes inscrit.";

function childrenGetData(ctx, postData) {
  var today = todayKeyParis();
  var weekKey = postData.weekKey ? String(postData.weekKey) : isoWeekKeyOfUtcDate(new Date(today + 'T00:00:00Z'));
  if (!weekMondayUtc(weekKey)) return voteFail('invalid', 'Semaine invalide.');
  var hasSlot = postData.slotId !== undefined && postData.slotId !== null && postData.slotId !== '';
  var slotId = hasSlot ? String(postData.slotId) : null;
  if (hasSlot) {
    var slot = parseSlotId(slotId);
    if (!slot || (ctx.projectId !== null && slot.projectId !== ctx.projectId)) return voteFail('invalid', 'Séance inconnue pour ce projet.');
  }
  var isTutor = ctx.tutorSessions !== null;
  if (isTutor && hasSlot && !tutorCanMark(ctx, slotId, weekKey)) return voteFail('forbidden', TUTOR_NOT_BOOKED);
  var year = schoolYearFor(today);
  var childRows = readVoteRows(ctx.sheets.children);
  var attendanceRows = readAttendanceRows(ctx.sheets.attendance);
  var isBureau = ctx.user.role === 'bureau';

  var children = [];
  var attendance = null;
  var doneSlots = [];
  var summary = null;
  if (ctx.projectId !== null) {
    var active = activeChildrenFromRows(childRows, ctx.projectId);
    children = active.map(function(c) { return { id: c.id, name: c.name }; });
    var ofProject = attendanceRows.filter(function(r) { return r.projectId === String(ctx.projectId); });
    var ofWeek = ofProject.filter(function(r) { return r.weekKey === weekKey; });
    ofWeek.forEach(function(r) { if (doneSlots.indexOf(r.slotId) === -1) doneSlots.push(r.slotId); });
    if (slotId !== null && doneSlots.indexOf(slotId) !== -1) {
      var activeIds = {};
      active.forEach(function(c) { activeIds[c.id] = true; });
      attendance = {
        slotId: slotId,
        weekKey: weekKey,
        presentIds: ofWeek.filter(function(r) { return r.slotId === slotId && r.present && activeIds[r.childId]; }).map(function(r) { return r.childId; })
      };
    }
    var stats = projectAttendanceStats(attendanceRows, ctx.projectId, year);
    var quota = weeklyQuotaFor(ctx.projectId);
    var perChild = active.map(function(c) {
      var mine = ofProject.filter(function(r) { return r.childId === c.id && r.date !== '' && r.date >= year.start && r.date <= year.end; });
      var counted = countAttendance(mine, quota);
      return { id: c.id, name: c.name, sessions: counted.sessions, present: counted.present, rate: percentOrNull(counted.present, counted.sessions) };
    });
    summary = { schoolYear: year.label, childCount: active.length, sessionCount: stats.sessionCount, rate: stats.rate, weeklyQuota: quota, children: perChild };
  }

  var overview = null;
  if (isBureau) {
    overview = CHILDREN_PROJECT_IDS.map(function(id) {
      var overviewStats = projectAttendanceStats(attendanceRows, id, year);
      return { projectId: id, childCount: activeChildrenFromRows(childRows, id).length, sessionCount: overviewStats.sessionCount, rate: overviewStats.rate };
    });
  }

  var allowedSlots = null;
  if (isTutor) {
    // Le tuteur ne voit les noms que pour la séance qu'il a choisie, et jamais le bilan de l'année.
    if (slotId === null) children = [];
    summary = null;
    allowedSlots = ctx.tutorSessions
      .filter(function(s) { return s.weekKey === weekKey && s.projectId === ctx.projectId; })
      .map(function(s) { return s.slotId; });
  }

  return {
    success: true,
    isBureau: isBureau,
    projects: ctx.accessible,
    projectId: ctx.projectId,
    weekKey: weekKey,
    slotId: slotId,
    children: children,
    attendance: attendance,
    doneSlots: doneSlots,
    summary: summary,
    overview: overview,
    allowedSlots: allowedSlots,
    weeklyQuota: weeklyQuotaFor(ctx.projectId)
  };
}

function childrenAdd(ctx, postData) {
  var wanted = Array.isArray(postData.names) ? postData.names : [];
  var cleaned = [];
  for (var i = 0; i < wanted.length; i++) {
    var name = cleanChildName(wanted[i]);
    if (name) cleaned.push(name);
  }
  if (cleaned.length === 0) return voteFail('invalid', 'Aucun nom saisi.');
  var known = {};
  readActiveChildren(ctx.sheets.children, ctx.projectId).forEach(function(c) { known[c.name.toLowerCase()] = true; });
  var added = 0;
  for (var j = 0; j < cleaned.length; j++) {
    var key = cleaned[j].toLowerCase();
    if (known[key]) continue;
    known[key] = true;
    ctx.sheets.children.appendRow([newChildId(), ctx.projectId, cleaned[j], true, todayKeyParis()]);
    added++;
  }
  return { success: true, added: added };
}

function childrenSaveAttendance(ctx, postData) {
  var slotId = String(postData.slotId);
  var weekKey = String(postData.weekKey);
  var slot = parseSlotId(slotId);
  if (!slot || slot.projectId !== ctx.projectId) return voteFail('invalid', 'Séance inconnue pour ce projet.');
  if (ctx.tutorSessions !== null && !tutorCanMark(ctx, slotId, weekKey)) return voteFail('forbidden', TUTOR_NOT_BOOKED);
  var date = sessionDateKey(weekKey, slotId);
  if (date === null) return voteFail('invalid', 'Semaine invalide.');
  if (date > todayKeyParis()) return voteFail('invalid', "L'appel ne peut pas être fait pour une séance à venir.");
  var children = readActiveChildren(ctx.sheets.children, ctx.projectId);
  if (children.length === 0) return voteFail('invalid', "Aucun enfant dans la liste de ce projet.");
  var presentIds = {};
  (Array.isArray(postData.presentIds) ? postData.presentIds : []).forEach(function(id) { presentIds[String(id)] = true; });

  // Remplace l'appel de la séance : on supprime les anciennes lignes en partant du bas pour garder les numéros valides.
  var existing = readAttendanceRows(ctx.sheets.attendance)
    .filter(function(r) { return r.projectId === String(ctx.projectId) && r.slotId === slotId && r.weekKey === weekKey; })
    .map(function(r) { return r.sheetRow; })
    .sort(function(a, b) { return b - a; });
  for (var i = 0; i < existing.length; i++) ctx.sheets.attendance.deleteRow(existing[i]);

  var markedAt = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy à HH:mm');
  for (var j = 0; j < children.length; j++) {
    ctx.sheets.attendance.appendRow([ctx.projectId, slotId, weekKey, children[j].id, presentIds[children[j].id] === true, ctx.user.id, markedAt]);
  }
  return { success: true, saved: children.length };
}

function childrenRemove(ctx, postData) {
  var children = readActiveChildren(ctx.sheets.children, ctx.projectId);
  for (var i = 0; i < children.length; i++) {
    if (children[i].id === String(postData.childId)) {
      ctx.sheets.children.getRange(children[i].sheetRow, 4).setValue(false);
      return { success: true };
    }
  }
  return voteFail('invalid', 'Enfant introuvable.');
}

// ==========================================
// GOÛTERS DES PROJETS
// ==========================================
// Chaque projet organise des goûters (vente à 1 € le produit). Tous les membres connectés voient les goûters, s'inscrivent
// à des créneaux d'une heure (9h à 19h, sans limite de personnes) et indiquent ce qu'ils apportent. Les chefs de projet
// (projets de la colonne J) et le Bureau ajoutent les dates, annulent un goûter et retirent l'inscription ou l'apport
// de quelqu'un. Les heures de goûter ne comptent pas pour l'attestation.
var GOUTER_TEXT_MAX = 80;
var GOUTER_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
var GOUTER_SHEETS = {
  gouters: { name: 'Gouters', headers: ['id', 'projectId', 'date', 'note', 'active', 'createdBy', 'createdAt'], textColumns: ['A', 'C', 'D'] },
  slots: { name: 'GouterCreneaux', headers: ['gouterId', 'hour', 'userId', 'createdAt'], textColumns: ['A', 'C'] },
  items: { name: 'GouterApports', headers: ['id', 'gouterId', 'userId', 'item', 'createdAt'], textColumns: ['A', 'B', 'C', 'D'] }
};

function getGouterSheet(def) {
  var existed = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(def.name) !== null;
  var sheet = getOrCreateSheet(def.name, def.headers);
  if (!existed) {
    for (var i = 0; i < def.textColumns.length; i++) {
      sheet.getRange(def.textColumns[i] + ':' + def.textColumns[i]).setNumberFormat('@');
    }
  }
  return sheet;
}

function getGouterSheets() {
  return {
    gouters: getGouterSheet(GOUTER_SHEETS.gouters),
    slots: getGouterSheet(GOUTER_SHEETS.slots),
    items: getGouterSheet(GOUTER_SHEETS.items)
  };
}

// La date d'un goûter est écrite en texte, mais Sheets peut la relire comme une date : on normalise toujours.
function gouterDateKey(value) {
  if (Object.prototype.toString.call(value) === '[object Date]') {
    return Utilities.formatDate(value, 'Europe/Paris', 'yyyy-MM-dd');
  }
  return String(value);
}

function isValidDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  var y = parseInt(value.substr(0, 4), 10);
  var m = parseInt(value.substr(5, 2), 10);
  var d = parseInt(value.substr(8, 2), 10);
  var date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function canManageProject(user, projectId) {
  return user.role === 'bureau' || (user.role === 'chef_projet' && user.projectIds.indexOf(projectId) !== -1);
}

function manageableProjectsOf(user) {
  return CHILDREN_PROJECT_IDS.filter(function(id) { return canManageProject(user, id); });
}

function gouterUserName(users, userId) {
  var user = findVoteUser(users, userId);
  return user ? user.name : 'Ancien membre';
}

// Goûters (actifs ou non) lus dans l'onglet, avec le numéro de ligne.
function readGouters(sheet) {
  return readVoteRows(sheet).map(function(r) {
    return {
      sheetRow: r.sheetRow,
      id: String(r.cells[0]),
      projectId: parseInt(r.cells[1], 10),
      date: gouterDateKey(r.cells[2]),
      note: r.cells[3] === null || r.cells[3] === undefined ? '' : String(r.cells[3]),
      active: isTrueCell(r.cells[4])
    };
  });
}

function handleGoutersAction(action, postData) {
  if (action !== 'getGouters' && action !== 'addGouters' && action !== 'cancelGouter' && action !== 'moveGouter' &&
      action !== 'setGouterSlot' && action !== 'addGouterItem' && action !== 'removeGouterItem') {
    return null;
  }
  var authenticated = false;
  try {
    authenticated = verifySessionToken(postData.requesterId, postData.token);
  } catch (authErr) {
    authenticated = false;
  }
  if (!authenticated) {
    return voteFail('unauthenticated', 'Votre session doit être renouvelée. Reconnectez-vous pour continuer.');
  }
  var isWrite = action !== 'getGouters';
  var lock = isWrite ? LockService.getScriptLock() : null;
  try {
    if (lock) lock.waitLock(15000);
    var users = readChildrenUsers();
    var user = findVoteUser(users, postData.requesterId);
    if (!user) return voteFail('forbidden', 'Compte introuvable.');
    var ctx = { user: user, users: users, sheets: getGouterSheets(), today: todayKeyParis() };
    if (action === 'getGouters') return goutersGet(ctx);
    if (action === 'addGouters') return goutersAdd(ctx, postData);
    if (action === 'cancelGouter') return goutersCancel(ctx, postData);
    if (action === 'moveGouter') return goutersMove(ctx, postData);
    if (action === 'setGouterSlot') return goutersSetSlot(ctx, postData);
    if (action === 'addGouterItem') return goutersAddItem(ctx, postData);
    return goutersRemoveItem(ctx, postData);
  } catch (err) {
    return voteFail('error', err.toString());
  } finally {
    if (lock) lock.releaseLock();
  }
}

function goutersGet(ctx) {
  var year = schoolYearFor(ctx.today);
  var gouters = readGouters(ctx.sheets.gouters).filter(function(g) {
    return g.active && g.date >= year.start && g.date <= year.end;
  });
  gouters.sort(function(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.projectId - b.projectId;
  });

  var slotRows = readVoteRows(ctx.sheets.slots);
  var itemRows = readVoteRows(ctx.sheets.items);
  var result = gouters.map(function(g) {
    var canManage = canManageProject(ctx.user, g.projectId);
    var slots = GOUTER_HOURS.map(function(hour) {
      var users = [];
      for (var i = 0; i < slotRows.length; i++) {
        var cells = slotRows[i].cells;
        if (String(cells[0]) === g.id && parseInt(cells[1], 10) === hour) {
          users.push({ userId: String(cells[2]), name: gouterUserName(ctx.users, cells[2]) });
        }
      }
      return { hour: hour, users: users };
    });
    var items = [];
    for (var j = 0; j < itemRows.length; j++) {
      var c = itemRows[j].cells;
      if (String(c[1]) !== g.id) continue;
      items.push({
        id: String(c[0]),
        item: String(c[3]),
        userId: String(c[2]),
        name: gouterUserName(ctx.users, c[2]),
        canRemove: String(c[2]) === ctx.user.id || canManage
      });
    }
    return { id: g.id, projectId: g.projectId, date: g.date, note: g.note, isPast: g.date < ctx.today, canManage: canManage, slots: slots, items: items };
  });

  return {
    success: true,
    isBureau: ctx.user.role === 'bureau',
    schoolYear: year.label,
    manageableProjects: manageableProjectsOf(ctx.user),
    gouters: result
  };
}

// « 2026-2-5 » est lu comme « 2026-02-05 » : le zéro n'est pas obligatoire. Toute autre forme est rendue telle quelle.
function normalizeDateLine(line) {
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(line);
  if (!m) return line;
  return m[1] + '-' + (m[2].length === 1 ? '0' + m[2] : m[2]) + '-' + (m[3].length === 1 ? '0' + m[3] : m[3]);
}

// Pourquoi une date (déjà normalisée) est refusée, en français pour l'utilisateur ; '' si elle est acceptable.
function gouterDateProblem(date, today, lastDay) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'format invalide (écrivez par exemple 2026-11-14)';
  if (!isValidDateKey(date)) return 'date inexistante';
  if (date < today) return 'date passée';
  if (date > lastDay) return "après le 31 août (fin de l'année scolaire)";
  return '';
}

function goutersAdd(ctx, postData) {
  var projectId = parseInt(postData.projectId, 10);
  if (isNaN(projectId) || CHILDREN_PROJECT_IDS.indexOf(projectId) === -1) return voteFail('invalid', 'Projet inconnu.');
  if (!canManageProject(ctx.user, projectId)) return voteFail('forbidden', "Vous ne pouvez pas gérer les goûters de ce projet.");
  var wanted = Array.isArray(postData.dates) ? postData.dates : [];
  // Une date est acceptée de aujourd'hui à la fin de l'année scolaire en cours : au-delà, elle ne serait pas affichée.
  var lastDay = schoolYearFor(ctx.today).end;
  var taken = {};
  readGouters(ctx.sheets.gouters).forEach(function(g) {
    if (g.active && g.projectId === projectId) taken[g.date] = true;
  });
  var toAdd = [];
  var ignored = [];
  var reasons = [];
  var anyValid = false;
  for (var i = 0; i < wanted.length; i++) {
    var line = String(wanted[i] === null || wanted[i] === undefined ? '' : wanted[i]).trim();
    if (line === '') continue;
    var date = normalizeDateLine(line);
    var problem = gouterDateProblem(date, ctx.today, lastDay);
    if (!problem) {
      anyValid = true;
      if (taken[date]) problem = 'déjà prise pour ce projet';
      else if (toAdd.indexOf(date) !== -1) problem = 'en double dans votre liste';
    }
    if (problem) {
      ignored.push(line);
      reasons.push(line + ' : ' + problem);
    } else {
      toAdd.push(date);
    }
  }
  // Rien d'acceptable (ni date valide déjà prise) : on dit quelle ligne est refusée et pourquoi, au lieu d'un succès à vide.
  if (!anyValid) {
    return voteFail('invalid', reasons.length > 0 ? 'Aucune date valide. ' + reasons.join(' ; ') + '.' : 'Aucune date saisie.');
  }
  var note = cleanFreeText(postData.note, GOUTER_TEXT_MAX);
  for (var j = 0; j < toAdd.length; j++) {
    ctx.sheets.gouters.appendRow([newRowId('g'), projectId, toAdd[j], note, true, ctx.user.id, todayKeyParis()]);
  }
  return { success: true, added: toAdd.length, ignored: ignored, reasons: reasons };
}

function goutersCancel(ctx, postData) {
  var gouter = null;
  var all = readGouters(ctx.sheets.gouters);
  for (var i = 0; i < all.length; i++) {
    if (all[i].active && all[i].id === String(postData.gouterId)) gouter = all[i];
  }
  if (!gouter) return voteFail('invalid', 'Goûter introuvable.');
  if (!canManageProject(ctx.user, gouter.projectId)) return voteFail('forbidden', "Vous ne pouvez pas gérer les goûters de ce projet.");
  if (gouter.date < ctx.today) return voteFail('invalid', 'Ce goûter est passé : il ne peut plus être annulé.');
  ctx.sheets.gouters.getRange(gouter.sheetRow, 5).setValue(false);
  return { success: true };
}

// Change la date d'un goûter à venir : les inscriptions et les apports restent attachés à son identifiant.
function goutersMove(ctx, postData) {
  var gouter = null;
  var all = readGouters(ctx.sheets.gouters);
  for (var i = 0; i < all.length; i++) {
    if (all[i].active && all[i].id === String(postData.gouterId)) gouter = all[i];
  }
  if (!gouter) return voteFail('invalid', 'Goûter introuvable.');
  if (!canManageProject(ctx.user, gouter.projectId)) return voteFail('forbidden', "Vous ne pouvez pas gérer les goûters de ce projet.");
  if (gouter.date < ctx.today) return voteFail('invalid', 'Ce goûter est passé : sa date ne peut plus être modifiée.');
  var date = normalizeDateLine(String(postData.date === null || postData.date === undefined ? '' : postData.date).trim());
  var problem = gouterDateProblem(date, ctx.today, schoolYearFor(ctx.today).end);
  if (problem) return voteFail('invalid', 'Date refusée : ' + problem + '.');
  if (date === gouter.date) return { success: true };
  for (var j = 0; j < all.length; j++) {
    if (all[j].active && all[j].projectId === gouter.projectId && all[j].id !== gouter.id && all[j].date === date) {
      return voteFail('invalid', 'Ce projet a déjà un goûter à cette date.');
    }
  }
  ctx.sheets.gouters.getRange(gouter.sheetRow, 3).setValue(date);
  return { success: true };
}

// Goûter actif et pas encore passé (date aujourd'hui ou à venir), sinon une réponse d'erreur.
function gouterOpenFor(ctx, gouterId) {
  var all = readGouters(ctx.sheets.gouters);
  for (var i = 0; i < all.length; i++) {
    if (all[i].active && all[i].id === String(gouterId)) {
      if (all[i].date < ctx.today) return { error: voteFail('invalid', 'Ce goûter est passé : il ne peut plus être modifié.') };
      return { gouter: all[i] };
    }
  }
  return { error: voteFail('invalid', 'Goûter introuvable.') };
}

function goutersSetSlot(ctx, postData) {
  var found = gouterOpenFor(ctx, postData.gouterId);
  if (found.error) return found.error;
  var gouter = found.gouter;

  var rawHour = postData.hour;
  var hour = typeof rawHour === 'number' ? rawHour : (typeof rawHour === 'string' && /^\d+$/.test(rawHour) ? parseInt(rawHour, 10) : NaN);
  if (GOUTER_HOURS.indexOf(hour) === -1) return voteFail('invalid', 'Créneau invalide : de 9h à 19h.');
  if (postData.joined !== true && postData.joined !== false) return voteFail('invalid', 'Requête invalide.');

  var hasTarget = postData.userId !== undefined && postData.userId !== null && postData.userId !== '';
  var targetId = hasTarget ? String(postData.userId) : ctx.user.id;
  if (targetId !== ctx.user.id && (postData.joined !== false || !canManageProject(ctx.user, gouter.projectId))) {
    return voteFail('forbidden', "Vous ne pouvez pas modifier l'inscription d'un autre membre.");
  }

  var rows = readVoteRows(ctx.sheets.slots);
  var already = false;
  // De bas en haut : supprimer une ligne décale les suivantes. Couvre aussi d'éventuels doublons saisis à la main.
  for (var i = rows.length - 1; i >= 0; i--) {
    var cells = rows[i].cells;
    if (String(cells[0]) === gouter.id && parseInt(cells[1], 10) === hour && String(cells[2]) === targetId) {
      already = true;
      if (!postData.joined) ctx.sheets.slots.deleteRow(rows[i].sheetRow);
    }
  }
  if (postData.joined && !already) ctx.sheets.slots.appendRow([gouter.id, hour, targetId, new Date().toISOString()]);
  return { success: true };
}

function goutersAddItem(ctx, postData) {
  var found = gouterOpenFor(ctx, postData.gouterId);
  if (found.error) return found.error;
  var text = cleanFreeText(postData.item, GOUTER_TEXT_MAX);
  if (!text) return voteFail('invalid', 'Indiquez ce que vous apportez.');
  var id = newRowId('a');
  ctx.sheets.items.appendRow([id, found.gouter.id, ctx.user.id, text, new Date().toISOString()]);
  return { success: true, id: id };
}

function goutersRemoveItem(ctx, postData) {
  var rows = readVoteRows(ctx.sheets.items);
  var target = null;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].cells[0]) === String(postData.itemId)) target = rows[i];
  }
  if (!target) return voteFail('invalid', 'Apport introuvable.');
  var found = gouterOpenFor(ctx, target.cells[1]);
  if (found.error) return found.error;
  var isAuthor = String(target.cells[2]) === ctx.user.id;
  if (!isAuthor && !canManageProject(ctx.user, found.gouter.projectId)) {
    return voteFail('forbidden', "Vous ne pouvez retirer que vos propres apports.");
  }
  ctx.sheets.items.deleteRow(target.sheetRow);
  return { success: true };
}

// ==========================================
// HEURES MANUELLES ET MEMBRES RENOUVELANTS
// ==========================================
// Avant ce bloc, ces données n'existaient que dans le navigateur de la personne qui les saisissait.
// Le Bureau attribue des heures à n'importe qui ; un chef de projet seulement pour ses projets (colonne J) et à un
// membre qui a une réservation sur un créneau de ce projet. Rôle et projets viennent toujours du Sheet.

var MANUAL_HOURS_ACTIONS = ['getManualHours', 'addManualHours', 'deleteManualHours', 'importManualHours', 'getExemptions', 'setExemption', 'importExemptions'];
var MANUAL_HOURS_SHEET = {
  name: 'HeuresManuelles',
  headers: ['id', 'userId', 'userName', 'hours', 'reason', 'grantedBy', 'grantedById', 'projectId', 'createdAt'],
  textColumns: ['A', 'B', 'C', 'E', 'F', 'G', 'I']
};
var MANUAL_HOURS_MIN = 0.5;
var MANUAL_HOURS_MAX = 50;
var MANUAL_REASON_MIN = 8;
var MANUAL_REASON_MAX = 300;
var MANUAL_NAME_MAX = 60;
var MANUAL_DUPLICATE_WINDOW_MS = 120 * 1000;
var MANUAL_IMPORT_MAX = 500;
var EXEMPTIONS_SHEET = {
  name: 'ExemptionsQuota',
  headers: ['userId', 'userName', 'grantedBy', 'grantedAt', 'year', 'note'],
  textColumns: ['A', 'B', 'C', 'D', 'E', 'F']
};
var EXEMPTION_NOTE_MAX = 200;
var EXEMPTION_YEAR_MAX = 20;

function getManualHoursSheet() {
  return getGouterSheet(MANUAL_HOURS_SHEET);
}

// Les heures sont écrites comme nombres, mais un Sheet réglé en français peut les relire en texte (« 2,5 »).
function parseHoursCell(value) {
  var n = Number(String(value === null || value === undefined ? '' : value).replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

function readManualHours(sheet) {
  return readVoteRows(sheet).map(function(r) {
    var c = r.cells;
    var projectId = parseInt(c[7], 10);
    return {
      sheetRow: r.sheetRow,
      id: String(c[0]),
      userId: String(c[1]),
      userName: String(c[2]),
      hours: parseHoursCell(c[3]),
      reason: String(c[4]),
      grantedBy: String(c[5]),
      grantedById: c[6] === null || c[6] === undefined ? '' : String(c[6]),
      projectId: CHILDREN_PROJECT_IDS.indexOf(projectId) === -1 ? null : projectId,
      createdAt: c[8] === null || c[8] === undefined ? '' : String(c[8])
    };
  });
}

function publicManualHour(entry) {
  var out = {
    id: entry.id,
    userId: entry.userId,
    userName: entry.userName,
    hours: entry.hours,
    reason: entry.reason,
    grantedBy: entry.grantedBy,
    grantedById: entry.grantedById,
    createdAt: entry.createdAt
  };
  if (entry.projectId !== null) out.projectId = entry.projectId;
  return out;
}

// Contrôle commun à l'ajout et à l'import : heures (0,5 à 50 par pas de 0,5), justification (8 à 300 caractères),
// projet (1 à 9, ou absent pour la mission générale). Renvoie { error } ou les valeurs nettoyées.
function validateManualHourFields(fields) {
  var raw = fields.hours;
  if (raw === null || raw === undefined || String(raw).trim() === '') return { error: "Nombre d'heures invalide." };
  var hours = Number(String(raw).replace(',', '.'));
  if (isNaN(hours) || hours < MANUAL_HOURS_MIN || hours > MANUAL_HOURS_MAX || Math.round(hours * 2) !== hours * 2) {
    return { error: "Le nombre d'heures doit être compris entre 0,5 et 50, par pas de 0,5." };
  }
  var reason = cleanFreeText(fields.reason, 1000);
  if (reason.length < MANUAL_REASON_MIN || reason.length > MANUAL_REASON_MAX) {
    return { error: 'La justification doit faire entre ' + MANUAL_REASON_MIN + ' et ' + MANUAL_REASON_MAX + ' caractères.' };
  }
  var projectId = null;
  if (fields.projectId !== null && fields.projectId !== undefined && String(fields.projectId).trim() !== '') {
    projectId = parseInt(fields.projectId, 10);
    if (isNaN(projectId) || CHILDREN_PROJECT_IDS.indexOf(projectId) === -1) return { error: 'Projet inconnu.' };
  }
  return { hours: hours, reason: reason, projectId: projectId };
}

// Le membre a au moins une réservation (autre qu'annulée) sur un créneau du projet : slotId « slot-<projet>-<jour> ».
function memberHasBookingOnProject(userId, projectId) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Bookings');
  if (!sheet) return false;
  var values = sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    var match = /^slot-(\d+)-/.exec(String(values[i][1]));
    if (!match || parseInt(match[1], 10) !== projectId) continue;
    if (String(values[i][2]) !== userId) continue;
    if (String(values[i][5]) === 'annule') continue;
    return true;
  }
  return false;
}

function handleHoursAction(action, postData) {
  if (MANUAL_HOURS_ACTIONS.indexOf(action) === -1) return null;
  var authenticated = false;
  try {
    authenticated = verifySessionToken(postData.requesterId, postData.token);
  } catch (authErr) {
    authenticated = false;
  }
  if (!authenticated) {
    return voteFail('unauthenticated', 'Votre session doit être renouvelée. Reconnectez-vous pour continuer.');
  }
  var isWrite = action !== 'getManualHours' && action !== 'getExemptions';
  var lock = isWrite ? LockService.getScriptLock() : null;
  try {
    if (lock) lock.waitLock(15000);
    var users = readChildrenUsers();
    var user = findVoteUser(users, postData.requesterId);
    if (!user) return voteFail('forbidden', 'Compte introuvable.');
    var ctx = { user: user, users: users, today: todayKeyParis() };
    if (action === 'getManualHours') return manualHoursGet(ctx);
    if (action === 'addManualHours') return manualHoursAdd(ctx, postData);
    if (action === 'deleteManualHours') return manualHoursDelete(ctx, postData);
    if (action === 'importManualHours') return manualHoursImport(ctx, postData);
    if (action === 'getExemptions') return exemptionsGet(ctx);
    if (action === 'setExemption') return exemptionsSet(ctx, postData);
    return exemptionsImport(ctx, postData);
  } catch (err) {
    return voteFail('error', err.toString());
  } finally {
    if (lock) lock.releaseLock();
  }
}

function manualHoursGet(ctx) {
  var user = ctx.user;
  var visible = readManualHours(getManualHoursSheet()).filter(function(entry) {
    if (user.role === 'bureau') return true;
    if (entry.userId === user.id) return true;
    return user.role === 'chef_projet' && entry.projectId !== null && canManageProject(user, entry.projectId);
  });
  visible.sort(function(a, b) {
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    return b.sheetRow - a.sheetRow;
  });
  return {
    success: true,
    isBureau: user.role === 'bureau',
    manageableProjects: manageableProjectsOf(user),
    manualHours: visible.map(publicManualHour)
  };
}

function manualHoursAdd(ctx, postData) {
  var user = ctx.user;
  if (user.role !== 'bureau' && user.role !== 'chef_projet') {
    return voteFail('forbidden', "Seuls le Bureau et les chefs de projet peuvent attribuer des heures.");
  }
  var fields = validateManualHourFields(postData);
  if (fields.error) return voteFail('invalid', fields.error);

  var userId = String(postData.userId === null || postData.userId === undefined ? '' : postData.userId).trim();
  var targetName = '';
  var listed = findVoteUser(ctx.users, userId);
  if (listed) {
    targetName = listed.name;
  } else if (/^custom-[a-z0-9-]{1,60}$/.test(userId)) {
    if (user.role !== 'bureau') return voteFail('forbidden', "Seul le Bureau peut attribuer des heures à un membre hors liste.");
    targetName = cleanFreeText(postData.userName, MANUAL_NAME_MAX);
    if (!targetName) return voteFail('invalid', 'Nom du membre manquant.');
  } else {
    return voteFail('invalid', 'Membre introuvable.');
  }

  if (user.role === 'chef_projet') {
    // Les heures comptent pour l'attestation : un chef de projet ne se les attribue pas à lui-même.
    if (userId === user.id) return voteFail('forbidden', "Vous ne pouvez pas vous attribuer des heures à vous-même.");
    if (fields.projectId === null || !canManageProject(user, fields.projectId)) {
      return voteFail('forbidden', 'Vous ne pouvez attribuer des heures que pour vos projets.');
    }
    if (!memberHasBookingOnProject(userId, fields.projectId)) {
      return voteFail('forbidden', "Ce membre n'a aucune réservation sur ce projet.");
    }
  }

  var sheet = getManualHoursSheet();
  // Double clic : la même attribution du même auteur, enregistrée il y a moins de 2 minutes, n'est pas répétée.
  var now = nowMs();
  var recent = readManualHours(sheet);
  for (var i = recent.length - 1; i >= 0 && i >= recent.length - 50; i--) {
    var e = recent[i];
    var age = now - new Date(e.createdAt).getTime();
    if (e.grantedById === user.id && e.userId === userId && e.hours === fields.hours && e.reason === fields.reason &&
        e.projectId === fields.projectId && !isNaN(age) && age >= 0 && age < MANUAL_DUPLICATE_WINDOW_MS) {
      return { success: true, id: e.id };
    }
  }

  var id = newRowId('h');
  sheet.appendRow([id, userId, targetName, fields.hours, fields.reason, user.name, user.id,
    fields.projectId === null ? '' : fields.projectId, new Date(now).toISOString()]);
  return { success: true, id: id };
}

function manualHoursDelete(ctx, postData) {
  var user = ctx.user;
  if (user.role !== 'bureau' && user.role !== 'chef_projet') {
    return voteFail('forbidden', "Seuls le Bureau et les chefs de projet peuvent supprimer une attribution.");
  }
  var sheet = getManualHoursSheet();
  var target = null;
  var all = readManualHours(sheet);
  for (var i = 0; i < all.length; i++) {
    if (all[i].id === String(postData.id)) target = all[i];
  }
  if (!target) return voteFail('invalid', 'Attribution introuvable.');
  var allowed = user.role === 'bureau' ||
    (target.grantedById === user.id && target.projectId !== null && canManageProject(user, target.projectId));
  if (!allowed) return voteFail('forbidden', 'Vous ne pouvez supprimer que vos propres attributions, pour vos projets.');
  sheet.deleteRow(target.sheetRow);
  return { success: true };
}

// Date ISO valide telle quelle, sinon l'instant présent.
function isoOrNow(value) {
  var time = new Date(String(value === null || value === undefined ? '' : value)).getTime();
  return new Date(isNaN(time) ? nowMs() : time).toISOString();
}

// Identifiant de membre accepté à l'import : lettres, chiffres, tiret et souligné (pas de formule, pas d'espace).
function isImportableUserId(value) {
  return /^[A-Za-z0-9_-]{1,80}$/.test(String(value === null || value === undefined ? '' : value));
}

// Reprend dans le Sheet les heures que le Bureau avait saisies dans son navigateur (jusqu'ici jamais envoyées au serveur).
function manualHoursImport(ctx, postData) {
  if (ctx.user.role !== 'bureau') return voteFail('forbidden', "Seul le Bureau peut importer des heures.");
  var entries = postData.entries;
  if (!Array.isArray(entries) || entries.length > MANUAL_IMPORT_MAX) {
    return voteFail('invalid', 'Liste invalide (' + MANUAL_IMPORT_MAX + ' entrées au plus).');
  }
  var sheet = getManualHoursSheet();
  var known = {};
  readManualHours(sheet).forEach(function(e) { known[e.id] = true; });
  var imported = 0;
  for (var i = 0; i < entries.length; i++) {
    var entry = entries[i];
    if (!entry || typeof entry !== 'object') continue;
    var id = String(entry.id === null || entry.id === undefined ? '' : entry.id);
    var fields = validateManualHourFields(entry);
    var name = cleanFreeText(entry.userName, MANUAL_NAME_MAX);
    if (!/^[A-Za-z][A-Za-z0-9_-]{2,60}$/.test(id) || known[id] || fields.error || !isImportableUserId(entry.userId) || !name) continue;
    sheet.appendRow([id, String(entry.userId), name, fields.hours, fields.reason, cleanFreeText(entry.grantedBy, MANUAL_NAME_MAX), '',
      fields.projectId === null ? '' : fields.projectId, isoOrNow(entry.createdAt)]);
    known[id] = true;
    imported++;
  }
  return { success: true, imported: imported, ignored: entries.length - imported };
}

function getExemptionsSheet() {
  return getGouterSheet(EXEMPTIONS_SHEET);
}

function readExemptions(sheet) {
  return readVoteRows(sheet).map(function(r) {
    var c = r.cells;
    return {
      sheetRow: r.sheetRow,
      userId: String(c[0]),
      userName: String(c[1]),
      grantedBy: c[2] === null || c[2] === undefined ? '' : String(c[2]),
      grantedAt: c[3] === null || c[3] === undefined ? '' : String(c[3]),
      year: c[4] === null || c[4] === undefined ? '' : String(c[4]),
      note: c[5] === null || c[5] === undefined ? '' : String(c[5])
    };
  });
}

function exemptionsGet(ctx) {
  var user = ctx.user;
  var all = readExemptions(getExemptionsSheet());
  var visible = all.filter(function(e) {
    return user.role === 'bureau' || user.role === 'chef_projet' || e.userId === user.id;
  });
  return {
    success: true,
    exemptions: visible.map(function(e) {
      return { userId: e.userId, userName: e.userName, grantedBy: e.grantedBy, grantedAt: e.grantedAt, year: e.year, note: e.note };
    })
  };
}

function exemptionsSet(ctx, postData) {
  if (ctx.user.role !== 'bureau') return voteFail('forbidden', "Seul le Bureau peut modifier les membres renouvelants.");
  if (postData.exempt !== true && postData.exempt !== false) return voteFail('invalid', 'Valeur « exempt » manquante.');
  var userId = String(postData.userId === null || postData.userId === undefined ? '' : postData.userId).trim();
  var name = '';
  var listed = findVoteUser(ctx.users, userId);
  if (listed) {
    name = listed.name;
  } else if (/^custom-[a-z0-9-]{1,60}$/.test(userId)) {
    name = cleanFreeText(postData.userName, MANUAL_NAME_MAX);
  }
  if (!name) return voteFail('invalid', 'Membre introuvable.');

  var sheet = getExemptionsSheet();
  var existing = readExemptions(sheet).filter(function(e) { return e.userId === userId; });
  if (postData.exempt === true) {
    if (existing.length === 0) {
      sheet.appendRow([userId, name, ctx.user.name, new Date(nowMs()).toISOString(),
        cleanFreeText(postData.year, EXEMPTION_YEAR_MAX), cleanFreeText(postData.note, EXEMPTION_NOTE_MAX)]);
    }
  } else {
    for (var i = existing.length - 1; i >= 0; i--) sheet.deleteRow(existing[i].sheetRow);
  }
  return { success: true };
}

function exemptionsImport(ctx, postData) {
  if (ctx.user.role !== 'bureau') return voteFail('forbidden', "Seul le Bureau peut importer les membres renouvelants.");
  var entries = postData.entries;
  if (!Array.isArray(entries) || entries.length > MANUAL_IMPORT_MAX) {
    return voteFail('invalid', 'Liste invalide (' + MANUAL_IMPORT_MAX + ' entrées au plus).');
  }
  var sheet = getExemptionsSheet();
  var known = {};
  readExemptions(sheet).forEach(function(e) { known[e.userId] = true; });
  var imported = 0;
  for (var i = 0; i < entries.length; i++) {
    var entry = entries[i];
    if (!entry || typeof entry !== 'object') continue;
    var name = cleanFreeText(entry.userName, MANUAL_NAME_MAX);
    if (!isImportableUserId(entry.userId) || known[String(entry.userId)] || !name) continue;
    sheet.appendRow([String(entry.userId), name, cleanFreeText(entry.grantedBy, MANUAL_NAME_MAX), isoOrNow(entry.grantedAt),
      cleanFreeText(entry.year, EXEMPTION_YEAR_MAX), cleanFreeText(entry.note, EXEMPTION_NOTE_MAX)]);
    known[String(entry.userId)] = true;
    imported++;
  }
  return { success: true, imported: imported, ignored: entries.length - imported };
}

// ==========================================
// RÉSERVATIONS PLACÉES PAR UN RESPONSABLE
// ==========================================
// Tous les tuteurs n'ont pas encore leur code : le Bureau, et un chef de projet pour ses projets (colonne J), placent
// des membres de la liste sur un créneau, passé, du jour ou à venir. Un créneau passé donne directement « présent »
// (confirmé par le responsable, les heures comptent) ; un créneau du jour ou à venir donne « prévu », à valider ensuite.

var MEMBER_BOOKING_ACTIONS = ['addMemberBookings', 'removeMemberBooking'];
var MEMBER_BOOKING_MAX = 50;
var BOOKING_HEADERS = ['id', 'slotId', 'userId', 'userName', 'weekKey', 'status', 'validatedBy', 'validatedAt'];

function handleMemberBookingAction(action, postData) {
  if (MEMBER_BOOKING_ACTIONS.indexOf(action) === -1) return null;
  var authenticated = false;
  try {
    authenticated = verifySessionToken(postData.requesterId, postData.token);
  } catch (authErr) {
    authenticated = false;
  }
  if (!authenticated) {
    return voteFail('unauthenticated', 'Votre session doit être renouvelée. Reconnectez-vous pour continuer.');
  }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    var users = readChildrenUsers();
    var user = findVoteUser(users, postData.requesterId);
    if (!user) return voteFail('forbidden', 'Compte introuvable.');
    if (user.role !== 'bureau' && user.role !== 'chef_projet') {
      return voteFail('forbidden', 'Seuls le Bureau et les chefs de projet peuvent placer des membres sur un créneau.');
    }
    var ctx = { user: user, users: users, today: todayKeyParis(), sheet: getOrCreateSheet('Bookings', BOOKING_HEADERS) };
    if (action === 'addMemberBookings') return memberBookingsAdd(ctx, postData);
    return memberBookingRemove(ctx, postData);
  } catch (err) {
    return voteFail('error', err.toString());
  } finally {
    lock.releaseLock();
  }
}

function memberBookingsAdd(ctx, postData) {
  var slot = parseSlotId(postData.slotId);
  if (!slot || CHILDREN_PROJECT_IDS.indexOf(slot.projectId) === -1) return voteFail('invalid', 'Créneau inconnu.');
  if (!canManageProject(ctx.user, slot.projectId)) return voteFail('forbidden', 'Vous ne pouvez placer des membres que sur les créneaux de vos projets.');
  var date = sessionDateKey(postData.weekKey, postData.slotId);
  if (!date) return voteFail('invalid', 'Semaine invalide.');
  var year = schoolYearFor(ctx.today);
  if (date < year.start || date > year.end) return voteFail('invalid', "Cette semaine n'est pas dans l'année scolaire en cours.");
  var unavailable = sessionAvailabilityProblem(postData.slotId, date);
  if (unavailable) return voteFail('conflict', unavailable);

  var wanted = Array.isArray(postData.userIds) ? postData.userIds : [];
  if (wanted.length === 0 || wanted.length > MEMBER_BOOKING_MAX) {
    return voteFail('invalid', 'Choisissez entre 1 et ' + MEMBER_BOOKING_MAX + ' membres.');
  }
  var members = [];
  var seen = {};
  for (var i = 0; i < wanted.length; i++) {
    var member = findVoteUser(ctx.users, wanted[i]);
    if (!member) return voteFail('invalid', 'Membre introuvable.');
    if (!seen[member.id]) {
      seen[member.id] = true;
      members.push(member);
    }
  }

  var isPast = date < ctx.today;
  var status = isPast ? 'confirme' : 'prevu';
  var stamp = new Date(nowMs()).toISOString();
  var values = ctx.sheet.getDataRange().getValues();
  var added = 0;
  var updated = 0;
  var already = 0;
  for (var m = 0; m < members.length; m++) {
    var found = 0;
    for (var r = 1; r < values.length; r++) {
      if (String(values[r][2]) === members[m].id && String(values[r][1]) === String(postData.slotId) && String(values[r][4]) === String(postData.weekKey)) {
        if (found === 0 || String(values[found - 1][5]) === 'annule') found = r + 1;
      }
    }
    if (found === 0) {
      ctx.sheet.appendRow(['bk-' + nowMs() + '-' + Math.random().toString(36).slice(2, 7), postData.slotId, members[m].id, members[m].name,
        postData.weekKey, status, isPast ? ctx.user.id : '', isPast ? stamp : '']);
      added++;
      continue;
    }
    var current = String(values[found - 1][5]);
    if (current === 'annule') {
      ctx.sheet.getRange(found, 4).setValue(members[m].name);
      ctx.sheet.getRange(found, 6).setValue(status);
      ctx.sheet.getRange(found, 7).setValue(isPast ? ctx.user.id : '');
      ctx.sheet.getRange(found, 8).setValue(isPast ? stamp : '');
      added++;
    } else if (current === 'prevu' && isPast) {
      ctx.sheet.getRange(found, 6).setValue('confirme');
      ctx.sheet.getRange(found, 7).setValue(ctx.user.id);
      ctx.sheet.getRange(found, 8).setValue(stamp);
      updated++;
    } else {
      already++;
    }
  }
  return { success: true, added: added, updated: updated, already: already, status: status };
}

function memberBookingRemove(ctx, postData) {
  var values = ctx.sheet.getDataRange().getValues();
  var row = 0;
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(postData.bookingId)) row = i + 1;
  }
  if (row === 0) return voteFail('invalid', 'Réservation introuvable.');
  var slot = parseSlotId(values[row - 1][1]);
  if (ctx.user.role !== 'bureau' && (!slot || !canManageProject(ctx.user, slot.projectId))) {
    return voteFail('forbidden', 'Vous ne pouvez retirer que des membres des créneaux de vos projets.');
  }
  ctx.sheet.deleteRow(row);
  return { success: true };
}

// ==========================================
// SÉANCES EXCEPTIONNELLES
// ==========================================
// Les séances régulières sont définies côté site (un créneau par projet et par jour). Cette feuille ne garde que les
// exceptions : « ajout » = une séance à une date précise avec ses horaires, « annulation » = une séance régulière
// qui n'a pas lieu à une date. Le Bureau agit sur tous les projets, un chef de projet sur ses projets (colonne J).

var SESSION_ACTIONS = ['addSession', 'cancelSession', 'restoreSession'];
var SESSIONS_SHEET = { name: 'Seances', headers: ['id', 'kind', 'projectId', 'date', 'startTime', 'endTime', 'slotId', 'createdBy', 'createdAt'] };
var SESSION_DAY_ABBR = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];

function getSessionsSheet() {
  var existed = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SESSIONS_SHEET.name) !== null;
  var sheet = getOrCreateSheet(SESSIONS_SHEET.name, SESSIONS_SHEET.headers);
  // Dates et heures en texte : Sheets ne doit pas les convertir en vraies dates.
  if (!existed) sheet.getRange('D:F').setNumberFormat('@');
  return sheet;
}

// Texte de la colonne « date », même si Sheets l'a converti en vraie date.
function sessionDateText(value) {
  if (Object.prototype.toString.call(value) === '[object Date]') return Utilities.formatDate(value, 'Europe/Paris', 'yyyy-MM-dd');
  return String(value === null || value === undefined ? '' : value);
}

// Texte des colonnes horaires, même si Sheets les a converties en vraies heures (1899-12-30).
function sessionTimeText(value) {
  if (Object.prototype.toString.call(value) === '[object Date]') return Utilities.formatDate(value, 'Europe/Paris', 'HH:mm');
  return String(value === null || value === undefined ? '' : value);
}

function readSessionChanges() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SESSIONS_SHEET.name);
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (!row[0] || !row[6]) continue;
    out.push({
      id: String(row[0]),
      kind: String(row[1]),
      projectId: parseInt(row[2], 10),
      date: sessionDateText(row[3]),
      startTime: sessionTimeText(row[4]),
      endTime: sessionTimeText(row[5]),
      slotId: String(row[6])
    });
  }
  return out;
}

// « yyyy-MM-dd » réel (le 30 février ou un texte quelconque donnent null) : date UTC du jour.
function parseSessionDate(text) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text));
  if (!m) return null;
  var d = new Date(Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)));
  return formatUtcDateKey(d) === String(text) ? d : null;
}

// « HH:MM » à deux chiffres, par pas de 5 minutes, entre 07:00 et 22:00. Renvoie les minutes depuis minuit, ou -1.
function parseSessionTime(text) {
  var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(text));
  if (!m) return -1;
  var minutes = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  if (minutes % 5 !== 0 || minutes < 7 * 60 || minutes > 22 * 60) return -1;
  return minutes;
}

function handleSessionAction(action, postData) {
  if (SESSION_ACTIONS.indexOf(action) === -1) return null;
  var authenticated = false;
  try {
    authenticated = verifySessionToken(postData.requesterId, postData.token);
  } catch (authErr) {
    authenticated = false;
  }
  if (!authenticated) {
    return voteFail('unauthenticated', 'Votre session doit être renouvelée. Reconnectez-vous pour continuer.');
  }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    var users = readChildrenUsers();
    var user = findVoteUser(users, postData.requesterId);
    if (!user) return voteFail('forbidden', 'Compte introuvable.');
    if (user.role !== 'bureau' && user.role !== 'chef_projet') {
      return voteFail('forbidden', 'Seuls le Bureau et les chefs de projet peuvent ajouter ou annuler une séance.');
    }
    var ctx = { user: user, today: todayKeyParis(), sheet: getSessionsSheet() };
    if (action === 'addSession') return sessionAdd(ctx, postData);
    if (action === 'cancelSession') return sessionCancel(ctx, postData);
    return sessionRestore(ctx, postData);
  } catch (err) {
    return voteFail('error', err.toString());
  } finally {
    lock.releaseLock();
  }
}

// Identifiant d'une séance ajoutée à une date (« slot-7-mer-s1a2b3c4 »), par opposition à un créneau régulier.
function isExtraSlotId(slotId) {
  return /^slot-\d{1,2}-(lun|mar|mer|jeu|ven|sam)-s[a-z0-9]{3,12}$/.test(String(slotId));
}

// Une réservation ne doit pas se rattacher à une séance annulée, supprimée, ou qui a lieu à une autre date.
// Renvoie le message à afficher, ou null si la séance est bien ouverte.
function sessionAvailabilityProblem(slotId, date) {
  var changes = readSessionChanges();
  var i;
  if (isExtraSlotId(slotId)) {
    for (i = 0; i < changes.length; i++) {
      if (changes[i].kind === 'ajout' && changes[i].slotId === String(slotId)) {
        return changes[i].date === date ? null : "Cette séance a lieu à une autre date.";
      }
    }
    return "Cette séance n'existe pas ou a été supprimée.";
  }
  for (i = 0; i < changes.length; i++) {
    if (changes[i].kind === 'annulation' && changes[i].slotId === String(slotId) && changes[i].date === date) return 'Cette séance est annulée.';
  }
  return null;
}

// L'appel des enfants a-t-il déjà été fait sur cette séance (créneau et semaine) ?
function sessionHasChildAttendance(slotId, weekKey) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CHILDREN_SHEETS.attendance.name);
  if (!sheet) return false;
  var values = sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][1]) === String(slotId) && String(values[i][2]) === String(weekKey)) return true;
  }
  return false;
}

function sessionAdd(ctx, postData) {
  var projectId = typeof postData.projectId === 'number' ? postData.projectId : NaN;
  if (CHILDREN_PROJECT_IDS.indexOf(projectId) === -1) return voteFail('invalid', 'Projet inconnu.');
  if (!canManageProject(ctx.user, projectId)) return voteFail('forbidden', 'Vous ne pouvez gérer que les séances de vos projets.');
  var day = parseSessionDate(postData.date);
  if (!day) return voteFail('invalid', 'Date invalide.');
  var dayIndex = (day.getUTCDay() + 6) % 7;
  if (dayIndex > 5) return voteFail('invalid', 'Pas de séance le dimanche.');
  var year = schoolYearFor(ctx.today);
  if (postData.date < year.start || postData.date > year.end) return voteFail('invalid', "Cette date n'est pas dans l'année scolaire en cours.");
  var start = parseSessionTime(postData.startTime);
  var end = parseSessionTime(postData.endTime);
  if (start < 0 || end < 0) return voteFail('invalid', 'Horaires invalides : entre 07:00 et 22:00, par pas de 5 minutes.');
  if (end <= start) return voteFail('invalid', "L'heure de fin doit être après l'heure de début.");

  var values = ctx.sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][1]) === 'ajout' && String(values[i][2]) === String(projectId) && sessionDateText(values[i][3]) === postData.date
      && sessionTimeText(values[i][4]) === postData.startTime && sessionTimeText(values[i][5]) === postData.endTime) {
      return voteFail('conflict', 'Cette séance existe déjà.');
    }
  }
  var id = newRowId('s');
  var slotId = 'slot-' + projectId + '-' + SESSION_DAY_ABBR[dayIndex] + '-' + id;
  appendSessionRow(ctx.sheet, [id, 'ajout', projectId, postData.date, postData.startTime, postData.endTime, slotId, ctx.user.id, new Date(nowMs()).toISOString()]);
  return { success: true, id: id, slotId: slotId };
}

function appendSessionRow(sheet, row) {
  var nextRow = sheet.getLastRow() + 1;
  sheet.getRange('D' + nextRow + ':F' + nextRow).setNumberFormat('@');
  sheet.appendRow(row);
}

// Lit la séance visée par une annulation ou un rétablissement : projet, droits, semaine, jour.
function sessionTarget(ctx, postData) {
  var slot = parseSlotId(postData.slotId);
  if (!slot || CHILDREN_PROJECT_IDS.indexOf(slot.projectId) === -1) return { error: voteFail('invalid', 'Séance inconnue.') };
  if (!canManageProject(ctx.user, slot.projectId)) return { error: voteFail('forbidden', 'Vous ne pouvez gérer que les séances de vos projets.') };
  var date = sessionDateKey(postData.weekKey, postData.slotId);
  if (!date) return { error: voteFail('invalid', 'Semaine invalide.') };
  return { slot: slot, date: date, isExtra: isExtraSlotId(postData.slotId) };
}

function sessionCancel(ctx, postData) {
  var target = sessionTarget(ctx, postData);
  if (target.error) return target.error;
  var values = ctx.sheet.getDataRange().getValues();
  var row = 0;
  for (var i = 1; i < values.length; i++) {
    if (target.isExtra) {
      if (String(values[i][1]) === 'ajout' && String(values[i][6]) === String(postData.slotId)) row = i + 1;
    } else if (String(values[i][1]) === 'annulation' && String(values[i][6]) === String(postData.slotId) && sessionDateText(values[i][3]) === target.date) {
      return voteFail('conflict', 'Cette séance est déjà annulée.');
    }
  }
  if (target.isExtra) {
    if (row === 0) return voteFail('invalid', 'Séance introuvable.');
    if (sessionDateText(values[row - 1][3]) !== target.date) return voteFail('invalid', 'Cette séance a lieu une autre semaine.');
  }

  // L'appel des enfants est rattaché à la séance : l'annuler le rendrait invisible mais il resterait compté.
  if (sessionHasChildAttendance(postData.slotId, postData.weekKey)) {
    return voteFail('conflict', "L'appel des enfants a déjà été fait sur cette séance : elle ne peut plus être annulée.");
  }

  // Les inscrits simples sont retirés ; une présence déjà validée (ou une absence) bloque l'annulation pour ne pas perdre d'heures.
  var bookings = getOrCreateSheet('Bookings', BOOKING_HEADERS);
  var data = bookings.getDataRange().getValues();
  var toCancel = [];
  for (var b = 1; b < data.length; b++) {
    if (String(data[b][1]) !== String(postData.slotId) || String(data[b][4]) !== String(postData.weekKey)) continue;
    var status = String(data[b][5]);
    if (status === 'confirme' || status === 'absent') {
      return voteFail('conflict', 'Des présences sont déjà validées sur cette séance. Remettez-les en attente avant de l\'annuler.');
    }
    if (status === 'prevu') toCancel.push({ row: b + 1, id: String(data[b][0]) });
  }
  // Les autres actions sur les réservations (disponibilités des tuteurs) ne prennent pas ce verrou : juste avant chaque
  // écriture, on s'assure que la ligne est toujours la même réservation, encore « prévue ».
  var cancelled = 0;
  for (var c = 0; c < toCancel.length; c++) {
    var target_ = toCancel[c];
    if (String(bookings.getRange(target_.row, 1).getValue()) === target_.id && String(bookings.getRange(target_.row, 6).getValue()) === 'prevu') {
      bookings.getRange(target_.row, 6).setValue('annule');
      cancelled++;
    }
  }

  if (target.isExtra) {
    ctx.sheet.deleteRow(row);
  } else {
    appendSessionRow(ctx.sheet, [newRowId('s'), 'annulation', target.slot.projectId, target.date, '', '', postData.slotId, ctx.user.id, new Date(nowMs()).toISOString()]);
  }
  return { success: true, cancelled: cancelled };
}

function sessionRestore(ctx, postData) {
  var target = sessionTarget(ctx, postData);
  if (target.error) return target.error;
  var values = ctx.sheet.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][1]) === 'annulation' && String(values[i][6]) === String(postData.slotId) && sessionDateText(values[i][3]) === target.date) {
      ctx.sheet.deleteRow(i + 1);
      return { success: true };
    }
  }
  return voteFail('invalid', "Cette séance n'est pas annulée.");
}

// ==========================================
// SAUVEGARDE HEBDOMADAIRE DU SHEET
// ==========================================
// Une copie du Sheet est déposée dans le dossier Drive « Sauvegardes Phoenix » (créé au besoin). Seules les 8 copies les
// plus récentes de ce dossier sont gardées : les plus anciennes vont à la corbeille. Rien d'autre n'est jamais touché.

var BACKUP_FOLDER_NAME = 'Sauvegardes Phoenix';
var BACKUP_PREFIX = 'Sauvegarde Phoenix ';
var BACKUP_KEEP = 8;

function sauvegarderLeSheet() {
  // Drive liste aussi les éléments mis à la corbeille : on les ignore, sinon une copie ou un dossier jeté à la main
  // compterait comme une sauvegarde valide (et serait effacé définitivement au bout de 30 jours).
  var folders = DriveApp.getFoldersByName(BACKUP_FOLDER_NAME);
  var folder = null;
  while (folders.hasNext() && !folder) {
    var candidate = folders.next();
    if (!candidate.isTrashed()) folder = candidate;
  }
  if (!folder) folder = DriveApp.createFolder(BACKUP_FOLDER_NAME);
  var name = BACKUP_PREFIX + todayKeyParis();
  var pattern = /^Sauvegarde Phoenix \d{4}-\d{2}-\d{2}$/;
  var copies = [];
  var files = folder.getFiles();
  while (files.hasNext()) {
    var file = files.next();
    if (!file.isTrashed() && pattern.test(file.getName())) copies.push(file);
  }
  var alreadyDone = copies.some(function(file) { return file.getName() === name; });
  if (!alreadyDone) {
    copies.push(DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId()).makeCopy(name, folder));
  }
  // Le tri se fait sur le nom (la date y figure) : une copie lancée à la main avec une autre date ne dérègle pas l'ordre.
  copies.sort(function(a, b) { return a.getName() < b.getName() ? 1 : (a.getName() > b.getName() ? -1 : 0); });
  for (var i = BACKUP_KEEP; i < copies.length; i++) copies[i].setTrashed(true);
  return name;
}

/**
 * À exécuter UNE FOIS dans l'éditeur Apps Script : planifie la sauvegarde chaque lundi (entre 3 h et 4 h) et en fait
 * une première tout de suite, ce qui déclenche la demande d'autorisation d'accès à Drive. Peut être relancée sans risque :
 * un éventuel ancien déclencheur de la même fonction est remplacé, les autres déclencheurs ne sont pas touchés.
 */
function installerSauvegardeHebdo() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'sauvegarderLeSheet') ScriptApp.deleteTrigger(triggers[i]);
  }
  ScriptApp.newTrigger('sauvegarderLeSheet').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(3).create();
  var name = sauvegarderLeSheet();
  Logger.log('Sauvegarde hebdomadaire installée (lundi, vers 3 h). Première copie : ' + name);
}

// ==========================================
// ÉQUIPE : COMPTES, CHEFS DE PROJET, BUREAU
// ==========================================
// Remplace les modifications à la main de la première feuille. Colonnes : A id, B nom, C identifiant, D mot de passe,
// E rôle, F projet(s), G e-mail, H case d'envoi, I date d'envoi, J projets dont le membre est chef.
// Un chef de projet peut nommer d'autres chefs sur ses projets, se retirer, créer un compte de tuteur et envoyer leurs
// premiers accès aux tuteurs de ses projets. Tout le reste est réservé au Bureau.
// Rôle et projets du demandeur sont toujours relus dans le Sheet, jamais pris dans la requête.
var TEAM_ACTIONS = ['teamGet', 'teamSetChefs', 'teamSetBureau', 'teamSaveMember', 'teamRemoveMember', 'teamSendAccess', 'teamSavePublicBureau', 'teamSetGuardian'];
var TEAM_MAX_CHANGES = 20;
var TEAM_NAME_MAX = 60;
var TEAM_PUBLIC_BUREAU_MAX = 20;
var PUBLIC_BUREAU_KEY = 'bureauMembers';
// Projets dont les chefs ont été changés depuis le site : pour ceux-là, les pages publiques affichent les noms du Sheet.
// Les autres gardent les noms écrits dans le site tant que personne n'a fait de passation.
var MANAGED_CHEFS_KEY = 'projectChefsManaged';
// « Architecte du site » : grade d'une seule personne, la gérante ou le gérant du site. Son rôle reste « bureau » dans le
// Sheet, donc tous les droits du Bureau s'appliquent d'office, y compris ceux qui seront ajoutés plus tard.
var SITE_GUARDIAN_KEY = 'siteGuardian';

function siteGuardianId() {
  try {
    return String(getSiteContentInternal(SITE_GUARDIAN_KEY) || '');
  } catch (err) {
    return '';
  }
}

// Le grade ne vaut que pour un membre du Bureau : s'il le quitte, la place est libre.
function currentGuardian(members) {
  var member = findVoteUser(members, siteGuardianId());
  return member && member.role === 'bureau' ? member : null;
}

// Le Bureau donne le grade tant que personne ne l'a ; ensuite, seule la personne en place peut le transmettre.
function teamSetGuardian(ctx, postData) {
  var guardian = currentGuardian(ctx.members);
  if (guardian && guardian.id !== ctx.user.id) return voteFail('forbidden', 'Seul ' + guardian.name + ' peut transmettre ce grade.');
  var member = findVoteUser(ctx.members, postData.userId);
  if (!member) return voteFail('not_found', 'Compte introuvable.');
  if (member.role !== 'bureau') return voteFail('invalid', "Ajoutez d'abord cette personne au Bureau.");
  saveSiteContentInternal(SITE_GUARDIAN_KEY, member.id);
  return { success: true };
}

function parseProjectIds(value) {
  var ids = [];
  String(value === null || value === undefined ? '' : value).split(',').forEach(function(item) {
    var id = parseInt(item.trim(), 10);
    if (!isNaN(id) && ids.indexOf(id) === -1) ids.push(id);
  });
  return ids;
}

function readTeamMembers(sheet) {
  var data = sheet.getDataRange().getValues();
  var text = function(value) { return value === null || value === undefined ? '' : String(value).trim(); };
  var members = [];
  for (var i = 1; i < data.length; i++) {
    if (data[i][0] === '' || data[i][0] === null || !data[i][1]) continue;
    members.push({
      row: i + 1,
      id: data[i][0].toString(),
      name: text(data[i][1]),
      login: text(data[i][2]),
      role: data[i][4] ? data[i][4].toString() : 'tuteur',
      projectIds: parseProjectIds(data[i][5]),
      email: text(data[i][6]),
      accessSent: isTrueCell(data[i][7]) || text(data[i][8]) !== '',
      chefProjectIds: parseProjectIds(data[i][9])
    });
  }
  return members;
}

function isChefOf(member, projectId) {
  return (member.role === 'chef_projet' || member.role === 'bureau') && member.chefProjectIds.indexOf(projectId) !== -1;
}

function requesterIsBureau(postData) {
  try {
    if (!verifySessionToken(postData.requesterId, postData.token)) return false;
  } catch (authErr) {
    return false;
  }
  var user = findVoteUser(readVoteUsers(), postData.requesterId);
  return !!user && user.role === 'bureau';
}

// Contenus qui ont leur propre action avec vérification : jamais modifiables par l'enregistrement générique.
function siteContentRefusal(postData) {
  if (postData.key === PUBLIC_BUREAU_KEY || postData.key === MANAGED_CHEFS_KEY || postData.key === SITE_GUARDIAN_KEY || !requesterIsBureau(postData)) {
    return { success: false, code: 'forbidden', error: 'Action réservée au Bureau. Reconnectez-vous si votre session a expiré.' };
  }
  return null;
}

function handleTeamAction(action, postData) {
  if (TEAM_ACTIONS.indexOf(action) === -1) return null;
  var authenticated = false;
  try {
    authenticated = verifySessionToken(postData.requesterId, postData.token);
  } catch (authErr) {
    authenticated = false;
  }
  if (!authenticated) {
    return voteFail('unauthenticated', 'Votre session doit être renouvelée. Reconnectez-vous pour continuer.');
  }
  var lock = action === 'teamGet' ? null : LockService.getScriptLock();
  try {
    if (lock) lock.waitLock(15000);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    var members = readTeamMembers(sheet);
    var user = findVoteUser(members, postData.requesterId);
    if (!user) return voteFail('forbidden', 'Compte introuvable.');
    var ctx = { user: user, members: members, sheet: sheet, isBureau: user.role === 'bureau' };
    if (!ctx.isBureau && user.role !== 'chef_projet') return voteFail('forbidden', 'Page réservée au Bureau et aux chefs de projet.');
    if (action === 'teamGet') return teamGet(ctx);
    if (action === 'teamSetChefs') return teamSetChefs(ctx, postData);
    var chefAllowed = (action === 'teamSaveMember' && !postData.userId) ||
      (action === 'teamSendAccess' && canSendFirstAccess(ctx, findVoteUser(members, postData.userId)));
    if (!ctx.isBureau && !chefAllowed) return voteFail('forbidden', 'Action réservée au Bureau.');
    if (action === 'teamSetBureau') return teamSetBureau(ctx, postData);
    if (action === 'teamSaveMember') return teamSaveMember(ctx, postData);
    if (action === 'teamRemoveMember') return teamRemoveMember(ctx, postData);
    if (action === 'teamSendAccess') return teamSendAccess(ctx, postData);
    if (action === 'teamSetGuardian') return teamSetGuardian(ctx, postData);
    return teamSavePublicBureau(postData);
  } catch (err) {
    return voteFail('error', err.toString());
  } finally {
    if (lock) lock.releaseLock();
  }
}

// Un chef n'envoie que des premiers accès, aux tuteurs de ses projets : il ne peut pas réinitialiser un compte déjà utilisé.
function canSendFirstAccess(ctx, member) {
  return !!member && member.role === 'tuteur' && !member.accessSent && member.email !== '' &&
    member.projectIds.some(function(id) { return isChefOf(ctx.user, id); });
}

function teamGet(ctx) {
  var guardian = currentGuardian(ctx.members);
  return {
    success: true,
    guardianId: guardian ? guardian.id : null,
    isBureau: ctx.isBureau,
    projectIds: ctx.isBureau ? CHILDREN_PROJECT_IDS : CHILDREN_PROJECT_IDS.filter(function(id) { return isChefOf(ctx.user, id); }),
    members: ctx.members.map(function(m) {
      var out = { id: m.id, name: m.name, role: m.role, projectIds: m.projectIds, chefProjectIds: m.chefProjectIds };
      if (ctx.isBureau ? !m.accessSent && m.email !== '' : canSendFirstAccess(ctx, m)) out.canSendFirstAccess = true;
      // Identifiants et adresses e-mail : pour le Bureau seulement.
      if (ctx.isBureau) {
        out.login = m.login;
        out.email = m.email;
      }
      return out;
    })
  };
}

// Comptes désignés par une liste d'identifiants, sans doublon ; null si la liste est invalide ou contient un inconnu.
function teamPick(ctx, ids) {
  if (ids === undefined || ids === null) return [];
  if (!Array.isArray(ids) || ids.length > TEAM_MAX_CHANGES) return null;
  var picked = [];
  for (var i = 0; i < ids.length; i++) {
    var member = findVoteUser(ctx.members, ids[i]);
    if (!member) return null;
    if (picked.indexOf(member) === -1) picked.push(member);
  }
  return picked;
}

// « 4, 7 » avec une espace : « 4,7 » serait lu comme le nombre 4,7 par un Sheet en français.
function teamWriteProjects(ctx, member, column, ids) {
  ctx.sheet.getRange(member.row, column).setValue(ids.join(', '));
}

function teamSetChefs(ctx, postData) {
  var projectId = parseInt(postData.projectId, 10);
  if (CHILDREN_PROJECT_IDS.indexOf(projectId) === -1) return voteFail('invalid', 'Projet inconnu.');
  if (!ctx.isBureau && !isChefOf(ctx.user, projectId)) return voteFail('forbidden', 'Vous ne pouvez confier que vos propres projets.');
  var add = teamPick(ctx, postData.addIds);
  var remove = teamPick(ctx, postData.removeIds);
  if (!add || !remove) return voteFail('invalid', 'Membre introuvable.');
  if (add.length + remove.length === 0) return voteFail('invalid', 'Aucun changement à enregistrer.');
  if (add.some(function(m) { return remove.indexOf(m) !== -1; })) return voteFail('invalid', 'Un membre ne peut pas être ajouté et retiré à la fois.');
  if (!ctx.isBureau && remove.some(function(m) { return m.id !== ctx.user.id; })) {
    return voteFail('forbidden', "Vous pouvez vous retirer, mais seul le Bureau peut retirer un autre chef de projet.");
  }
  var remaining = ctx.members.filter(function(m) {
    return add.indexOf(m) !== -1 || (isChefOf(m, projectId) && remove.indexOf(m) === -1);
  });
  if (remaining.length === 0) return voteFail('conflict', 'Le projet doit garder au moins un chef de projet. Choisissez d\'abord un successeur.');

  // Noté avant les changements de rôle : si l'exécution s'arrête en route, les pages publiques lisent déjà le Sheet.
  var managed = getSiteContentInternal(MANAGED_CHEFS_KEY);
  if (!Array.isArray(managed)) managed = [];
  if (managed.indexOf(projectId) === -1) saveSiteContentInternal(MANAGED_CHEFS_KEY, managed.concat([projectId]));

  add.forEach(function(m) {
    if (m.chefProjectIds.indexOf(projectId) === -1) teamWriteProjects(ctx, m, 10, m.chefProjectIds.concat([projectId]));
    if (m.projectIds.indexOf(projectId) === -1) {
      // Un tuteur quitte son ancien projet ; un responsable garde les siens.
      teamWriteProjects(ctx, m, 6, m.role === 'tuteur' ? [projectId] : m.projectIds.concat([projectId]));
    }
    if (m.role !== 'bureau' && m.role !== 'chef_projet') ctx.sheet.getRange(m.row, 5).setValue('chef_projet');
  });
  remove.forEach(function(m) {
    if (m.chefProjectIds.indexOf(projectId) === -1) return;
    var left = m.chefProjectIds.filter(function(id) { return id !== projectId; });
    teamWriteProjects(ctx, m, 10, left);
    if (left.length > 0) {
      teamWriteProjects(ctx, m, 6, m.projectIds.filter(function(id) { return id !== projectId; }));
    } else if (m.role === 'chef_projet') {
      // Plus aucun projet à gérer : il redevient tuteur et reste rattaché à son projet.
      ctx.sheet.getRange(m.row, 5).setValue('tuteur');
    }
  });
  return { success: true };
}

function teamSetBureau(ctx, postData) {
  var add = teamPick(ctx, postData.addIds);
  var remove = teamPick(ctx, postData.removeIds);
  if (!add || !remove) return voteFail('invalid', 'Membre introuvable.');
  if (add.length + remove.length === 0) return voteFail('invalid', 'Aucun changement à enregistrer.');
  if (add.some(function(m) { return remove.indexOf(m) !== -1; })) return voteFail('invalid', 'Un membre ne peut pas être ajouté et retiré à la fois.');
  var remaining = ctx.members.filter(function(m) {
    return add.indexOf(m) !== -1 || (m.role === 'bureau' && remove.indexOf(m) === -1);
  });
  if (remaining.length === 0) return voteFail('conflict', "Il doit rester au moins un membre du Bureau : sinon plus personne ne pourrait gérer le site.");
  // Les nouveaux d'abord : le Sheet n'est à aucun moment sans Bureau.
  add.forEach(function(m) { ctx.sheet.getRange(m.row, 5).setValue('bureau'); });
  remove.forEach(function(m) {
    if (m.role === 'bureau') ctx.sheet.getRange(m.row, 5).setValue(m.chefProjectIds.length > 0 ? 'chef_projet' : 'tuteur');
  });
  return { success: true };
}

function teamUniqueLogin(members, name) {
  var base = nomineeSlug(name).replace(/-/g, '.') || 'membre';
  // La réinitialisation du mot de passe accepte l'identifiant ou l'id : le nouvel identifiant ne doit croiser aucun des deux.
  var taken = {};
  members.forEach(function(m) {
    taken[m.login.toLowerCase()] = true;
    taken[m.id.toLowerCase()] = true;
  });
  var login = base;
  for (var n = 2; taken[login]; n++) login = base + n;
  return login;
}

// Première ligne libre sous le dernier membre. appendRow ne convient pas seul : des cases à cocher déjà posées plus bas
// (colonne H) comptent comme des lignes remplies et le nouveau compte partirait tout en bas du Sheet.
function teamAppendRow(sheet, cells) {
  var data = sheet.getDataRange().getValues();
  var last = 0;
  for (var i = 0; i < data.length; i++) {
    for (var c = 0; c < data[i].length; c++) {
      if (c !== 7 && data[i][c] !== '' && data[i][c] !== null && data[i][c] !== undefined) last = i + 1;
    }
  }
  if (last >= data.length) {
    sheet.appendRow(cells);
    return last + 1;
  }
  for (var k = 0; k < cells.length; k++) sheet.getRange(last + 1, k + 1).setValue(cells[k]);
  return last + 1;
}

function teamSaveMember(ctx, postData) {
  var name = cleanFreeText(postData.name, TEAM_NAME_MAX);
  if (name.length < 2) return voteFail('invalid', 'Le nom est obligatoire.');
  var email = String(postData.email || '').trim();
  if (email !== '' && !/^[A-Za-z0-9][^\s@,;]*@[^\s@,;]+\.[^\s@,;]+$/.test(email)) return voteFail('invalid', "L'adresse e-mail n'est pas valide.");
  if (email !== '') {
    var twin = ctx.members.filter(function(m) { return m.email.toLowerCase() === email.toLowerCase() && m.id !== String(postData.userId || ''); })[0];
    if (twin) return voteFail('conflict', 'Cette adresse est déjà celle de ' + twin.name + '.');
  }
  // projectId absent : inchangé. null : aucun projet.
  var hasProject = postData.projectId !== undefined;
  var projectId = postData.projectId === null || !hasProject ? null : parseInt(postData.projectId, 10);
  if (projectId !== null && CHILDREN_PROJECT_IDS.indexOf(projectId) === -1) return voteFail('invalid', 'Projet inconnu.');

  if (postData.userId) {
    var member = findVoteUser(ctx.members, postData.userId);
    if (!member) return voteFail('not_found', 'Compte introuvable.');
    ctx.sheet.getRange(member.row, 2).setValue(name);
    ctx.sheet.getRange(member.row, 7).setValue(email);
    // Un chef garde toujours les projets qu'il gère.
    if (hasProject) {
      var kept = member.role === 'chef_projet' ? member.chefProjectIds.slice() : [];
      if (projectId !== null && kept.indexOf(projectId) === -1) kept.unshift(projectId);
      teamWriteProjects(ctx, member, 6, kept);
    }
    return { success: true, id: member.id };
  }

  if (email === '') return voteFail('invalid', "L'adresse e-mail est obligatoire : c'est là que partent les accès.");
  var id = newRowId('m');
  var login = teamUniqueLogin(ctx.members, name);
  // Mot de passe inconnu de tous en attendant l'envoi des accès, qui en génère un nouveau.
  var row = teamAppendRow(ctx.sheet, [id, name, login, hashPassword(id, Utilities.getUuid()), 'tuteur', projectId === null ? '' : String(projectId), email, false, '', '']);
  if (postData.sendAccess === false) return { success: true, id: id, login: login, mailSent: false };
  var sent = teamMailAccess(ctx.sheet, { row: row, id: id, name: name, login: login, email: email });
  return { success: true, id: id, login: login, mailSent: sent };
}

// Nouveau mot de passe temporaire envoyé par e-mail. L'ancien reste valable si l'envoi échoue.
function teamMailAccess(sheet, member) {
  var password = Utilities.getUuid().replace(/-/g, '').substring(0, 10);
  var hash = hashPassword(member.id, password);
  try {
    envoyerIdentifiants(sheet, member.row, member.name, member.email, member.login, password);
  } catch (err) {
    Logger.log("Accès non envoyés : " + err.toString());
    return false;
  }
  sheet.getRange(member.row, 4).setValue(hash);
  sheet.getRange(member.row, 8).setValue(true);
  return true;
}

function teamSendAccess(ctx, postData) {
  var member = findVoteUser(ctx.members, postData.userId);
  if (!member) return voteFail('not_found', 'Compte introuvable.');
  if (!member.email || !member.login) return voteFail('invalid', "Ce compte n'a pas d'adresse e-mail ou pas d'identifiant.");
  if (!teamMailAccess(ctx.sheet, member)) return voteFail('error', "L'e-mail n'a pas pu partir. Le mot de passe actuel reste valable.");
  return { success: true };
}

function teamRemoveMember(ctx, postData) {
  var member = findVoteUser(ctx.members, postData.userId);
  if (!member) return voteFail('not_found', 'Compte introuvable.');
  if (member.id === ctx.user.id) return voteFail('forbidden', 'Vous ne pouvez pas supprimer votre propre compte.');
  if (member.role === 'bureau') return voteFail('conflict', "Retirez d'abord cette personne du Bureau.");
  var orphan = CHILDREN_PROJECT_IDS.some(function(projectId) {
    return isChefOf(member, projectId) && !ctx.members.some(function(m) { return m !== member && isChefOf(m, projectId); });
  });
  if (orphan) return voteFail('conflict', "Cette personne est le seul chef d'un projet. Confiez d'abord le projet à quelqu'un d'autre.");
  ctx.sheet.deleteRow(member.row);
  return { success: true };
}

// Cartes du Bureau affichées sur la page publique « Association ».
function teamSavePublicBureau(postData) {
  var list = postData.members;
  if (!Array.isArray(list) || list.length === 0 || list.length > TEAM_PUBLIC_BUREAU_MAX) {
    return voteFail('invalid', 'Le Bureau doit compter entre 1 et ' + TEAM_PUBLIC_BUREAU_MAX + ' membres.');
  }
  var clean = [];
  for (var i = 0; i < list.length; i++) {
    var m = list[i] || {};
    var photo = String(m.photo || '').trim();
    var linkedin = String(m.linkedin || '').trim();
    var entry = {
      id: String(m.id || '').replace(/[^A-Za-z0-9_-]/g, '').substring(0, 60) || newRowId('b'),
      firstName: cleanFreeText(m.firstName, TEAM_NAME_MAX),
      lastName: cleanFreeText(m.lastName, TEAM_NAME_MAX),
      role: cleanFreeText(m.role, 80),
      photo: photo,
      linkedin: linkedin
    };
    if (!entry.firstName || !entry.role) return voteFail('invalid', 'Le prénom et le rôle sont obligatoires.');
    if (photo !== '' && !/^\/images\/[A-Za-z0-9_\-\/.]{1,200}$/.test(photo)) return voteFail('invalid', "La photo n'a pas pu être enregistrée.");
    if (linkedin !== '' && !/^https:\/\/[^\s"'<>]{1,300}$/.test(linkedin)) return voteFail('invalid', 'Le lien LinkedIn doit commencer par https://');
    clean.push(entry);
  }
  saveSiteContentInternal(PUBLIC_BUREAU_KEY, clean);
  return { success: true, members: clean };
}

// Noms des chefs, par projet, pour les pages publiques (seulement les projets passés par la page « Équipe »).
function publicProjectChefs() {
  var out = {};
  try {
    var managed = getSiteContentInternal(MANAGED_CHEFS_KEY);
    if (!Array.isArray(managed) || managed.length === 0) return out;
    var members = readTeamMembers(SpreadsheetApp.getActiveSpreadsheet().getSheets()[0]);
    managed.forEach(function(projectId) {
      out[projectId] = members.filter(function(m) { return isChefOf(m, projectId); }).map(function(m) { return m.name; });
    });
  } catch (err) {
    Logger.log('Chefs de projet publics illisibles : ' + err.toString());
  }
  return out;
}

// ==========================================
// 4. ENVOI DE MAIL DYNAMIQUE SUR CASE À COCHER
// ==========================================
// FONCTION D'ENVOI D'E-MAIL PAR CASE À COCHER
// (Déclenchée uniquement par le déclencheur installable 'envoyerMailConnexion')
// ==========================================

// Point d'entrée du déclencheur « lors d'une modification ». Si deux déclencheurs existent (par exemple un par
// compte Google), la même case déclenche deux exécutions presque simultanées : sans protection, le membre reçoit
// deux fois ses accès. Le verrou fait attendre la seconde exécution, puis la mémoire courte la fait s'arrêter.
var MAIL_ACCES_ANTI_DOUBLON_SECONDES = 60;

function envoyerMailConnexion(e) {
  // Mêmes conditions que dans envoyerMailAcces (colonne H cochée, hors en-tête) : on évite de verrouiller pour toute autre modification.
  if (!e || !e.range || e.range.getColumn() !== 8 || e.range.getRow() <= 1 || e.range.getValue() !== true) return;

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var cache = CacheService.getScriptCache();
    var cle = 'mail-acces-ligne-' + e.range.getRow();
    if (cache.get(cle)) return; // déjà envoyé il y a moins d'une minute : doublon
    if (envoyerMailAcces(e) === true) {
      cache.put(cle, '1', MAIL_ACCES_ANTI_DOUBLON_SECONDES);
    }
  } finally {
    lock.releaseLock();
  }
}

function envoyerMailAcces(e) {
  if (!e || !e.source || !e.range) return;

  var sheet = e.source.getActiveSheet();
  var range = e.range;
  var row = range.getRow();
  var col = range.getColumn();
  
  var COLONNE_CASE_A_COCHER = 8; // Colonne H (Envoyer le mail)
  var COLONNE_EMAIL = 7;         // Colonne G (Adresse email)
  var COLONNE_NOM = 2;           // Colonne B (Nom prénom)
  var COLONNE_LOGIN = 3;         // Colonne C (Identifiant)
  var COLONNE_MDP = 4;           // Colonne D (Mot de passe)
  
  if (sheet.getName() !== e.source.getSheets()[0].getName()) {
    return;
  }
  
  if (row > 1 && col === COLONNE_CASE_A_COCHER && range.getValue() === true) {
    var nom = sheet.getRange(row, COLONNE_NOM).getValue();
    var email = sheet.getRange(row, COLONNE_EMAIL).getValue();
    var login = sheet.getRange(row, COLONNE_LOGIN).getValue();
    var mdp = sheet.getRange(row, COLONNE_MDP).getValue();
    
    if (!email || email.toString().indexOf("@") === -1) {
      SpreadsheetApp.getUi().alert("⚠️ Erreur : L'adresse email à la ligne " + row + " est absente ou invalide.");
      range.setValue(false);
      return;
    }
    
    if (!login || !mdp) {
      SpreadsheetApp.getUi().alert("⚠️ Erreur : L'identifiant ou le mot de passe est manquant pour " + (nom || "Ligne " + row) + ".");
      range.setValue(false);
      return;
    }

    if (isHashedPassword(mdp)) {
      SpreadsheetApp.getUi().alert("ℹ️ Le mot de passe de " + (nom || "la ligne " + row) + " est protégé : personne ne peut le relire. Pour renvoyer un accès, écrivez un nouveau mot de passe temporaire dans la colonne D, puis cochez de nouveau la case.");
      range.setValue(false);
      return;
    }
    
    try {
      envoyerIdentifiants(sheet, row, nom, email, login, mdp);
      protegerMotDePasseLigne(sheet, row);
      return true;
    } catch (error) {
      Logger.log("Erreur lors de l'envoi de l'email : " + error.toString());
      SpreadsheetApp.getUi().alert("❌ Impossible d'envoyer l'e-mail à la ligne " + row + " : " + error.toString());
      range.setValue(false);
    }
  }
}

// Envoie ses identifiants à un membre et note la date d'envoi en colonne I. Lève une erreur si aucun envoi n'aboutit.
// Partagé par la case à cocher du Sheet et par la page « Équipe » du site.
function envoyerIdentifiants(sheet, row, nom, email, login, mdp) {
  var sujet = "Phoenix EDC - Vos accès à votre espace planning";
  var siteUrl = "https://www.phoenix-egalite-des-chances.com/planning";
  
  var messageTexte = "Bonjour " + nom + ",\n\n"
    + "Bienvenue dans l'équipe Phoenix Égalité des Chances !\n\n"
    + "Voici vos identifiants personnels pour accéder à votre espace de gestion et planning :\n\n"
    + "• Identifiant (Login) : " + login + "\n"
    + "• Mot de passe : " + mdp + "\n\n"
    + "Pour vous connecter, rendez-vous sur le planning en ligne :\n"
    + siteUrl + "\n\n"
    + "En cas de difficulté pour vous connecter ou pour toute question, vous pouvez contacter directement Sohel à l'adresse suivante : haggui.sohel@gmail.com (ou répondre simplement à cet e-mail).\n\n"
    + "À très vite,\n"
    + "L'équipe Phoenix Égalité des Chances\n"
    + "phoenixedc.asso@gmail.com";

  var messageHtml = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #222; max-width: 580px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; background-color: #ffffff;">
      <div style="background-color: #1A103C; padding: 24px; text-align: center;">
        <h2 style="color: #ffffff; margin: 0; text-transform: uppercase; font-size: 17px; letter-spacing: 2px; font-weight: 800;">Phoenix Égalité des Chances</h2>
        <p style="color: #cbd5e1; margin: 6px 0 0 0; font-size: 12px;">Espace Tuteurs & Bénévoles</p>
      </div>
      
      <div style="padding: 28px 24px; line-height: 1.6;">
        <p style="font-size: 15px; margin-top: 0;">Bonjour <strong>${nom}</strong>,</p>
        <p style="font-size: 14px; color: #4b5563;">Bienvenue dans l'équipe ! Voici vos identifiants personnels pour vous connecter à votre espace tuteur sur notre site :</p>
        
        <div style="background-color: #f8fafc; padding: 18px 20px; border-radius: 10px; margin: 22px 0; border: 1px solid #e2e8f0; border-left: 4px solid #FF6B00;">
          <p style="margin: 4px 0; font-size: 14px; color: #1e293b;">
            <strong style="color: #0f172a;">Identifiant :</strong> 
            <span style="font-family: monospace; font-size: 15px; background-color: #e2e8f0; padding: 2px 8px; border-radius: 4px; margin-left: 6px; color: #0f172a;">${login}</span>
          </p>
          <p style="margin: 10px 0 4px 0; font-size: 14px; color: #1e293b;">
            <strong style="color: #0f172a;">Mot de passe :</strong> 
            <span style="font-family: monospace; font-size: 15px; background-color: #e2e8f0; padding: 2px 8px; border-radius: 4px; margin-left: 6px; color: #0f172a;">${mdp}</span>
          </p>
        </div>
        
        <div style="text-align: center; margin: 28px 0 20px 0;">
          <!--[if mso]>
          <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${siteUrl}" style="height:42px;v-text-anchor:middle;width:220px;" arcsize="50%" stroke="f" fillcolor="#FF6B00">
          <w:anchorlock/>
          <center>
          <![endif]-->
          <a href="${siteUrl}" target="_blank" style="display: inline-block; background-color: #FF6B00; background-image: linear-gradient(135deg, #FF6B00, #7C3AED); color: #ffffff !important; padding: 12px 28px; border-radius: 50px; font-weight: bold; font-size: 14px; text-decoration: none; box-shadow: 0 4px 12px rgba(255, 107, 0, 0.25);">
            Accéder au Planning &rarr;
          </a>
          <!--[if mso]>
          </center>
          </v:roundrect>
          <![endif]-->
        </div>

        <p style="font-size: 12px; color: #64748b; text-align: center; margin-bottom: 20px;">
          Lien direct : <a href="${siteUrl}" style="color: #FF6B00;">${siteUrl}</a>
        </p>

        <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #7C3AED; border-radius: 8px; padding: 14px 16px; margin: 20px 0; font-size: 13px; color: #334155; line-height: 1.5;">
          <strong>Besoin d'aide pour vous connecter ?</strong><br/>
          En cas de problème technique ou d'identifiant incorrect, vous pouvez contacter directement <strong>Sohel</strong> à l'adresse suivante : <a href="mailto:haggui.sohel@gmail.com" style="color: #7C3AED; font-weight: 600; text-decoration: underline;">haggui.sohel@gmail.com</a> (ou en répondant simplement à cet e-mail).
        </div>
        
        <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 24px 0 16px 0;" />
        
        <p style="font-size: 14px; margin: 0; color: #334155;">À très bientôt,</p>
        <p style="font-size: 14px; font-weight: bold; margin: 4px 0 0 0; color: #0f172a;">L'équipe Phoenix Égalité des Chances</p>
      </div>
      
      <div style="background-color: #f8fafc; padding: 14px 20px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #f1f5f9;">
        Phoenix Égalité des Chances • Support : <a href="mailto:haggui.sohel@gmail.com" style="color: #64748b; text-decoration: underline;">haggui.sohel@gmail.com</a> ou <a href="mailto:phoenixedc.asso@gmail.com" style="color: #64748b; text-decoration: underline;">phoenixedc.asso@gmail.com</a>
      </div>
    </div>
  `;
  
  var destinataire = email.toString().trim();
  try {
    // 1. Priorité à GmailApp : envoyé depuis l'authentique boîte Gmail, stocké dans les envoyés
    GmailApp.sendEmail(destinataire, sujet, messageTexte, {
      htmlBody: messageHtml,
      name: "Phoenix Égalité des Chances",
      replyTo: "phoenixedc.asso@gmail.com"
    });
  } catch (error) {
    // 2. Fallback avec MailApp si le quota ou les permissions GmailApp diffèrent
    MailApp.sendEmail({
      to: destinataire,
      subject: sujet,
      body: messageTexte,
      htmlBody: messageHtml,
      name: "Phoenix Égalité des Chances",
      replyTo: "phoenixedc.asso@gmail.com"
    });
  }
  sheet.getRange(row, 9).setValue("Envoyé le " + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy à HH:mm"));
}

/**
 * Exécutez cette fonction UNE FOIS dans l'éditeur Apps Script (sélectionnez-la dans le menu déroulant en haut et cliquez sur 'Exécuter')
 * pour accorder à Google les autorisations d'envoi d'e-mails.
 */
function validerAutorisationsMail() {
  var quota = MailApp.getRemainingDailyQuota();
  try {
    GmailApp.getAliases();
  } catch (e) {}
  SpreadsheetApp.getUi().alert("✅ Autorisations validées ! Quota d'e-mails disponible : " + quota + ". Vous pouvez désormais cocher les cases dans le Sheet pour envoyer les accès.");
}

/**
 * À exécuter UNE FOIS dans l'éditeur Apps Script (menu déroulant en haut, puis « Exécuter ») : remplace les mots de
 * passe en clair par leur empreinte pour tous les membres dont le mail d'accès est déjà parti (case « Envoyé » cochée).
 * Les autres lignes restent en clair jusqu'à l'envoi de leur mail, qui les protège ensuite automatiquement.
 * Peut être relancée sans risque.
 */
function protegerTousLesMotsDePasse() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var data = sheet.getDataRange().getValues();
  var proteges = 0;
  var enAttente = 0;
  for (var i = 1; i < data.length; i++) {
    var mdp = data[i][3];
    if (mdp === '' || mdp === null || isHashedPassword(mdp)) continue;
    if (data[i][7] === true) {
      if (protegerMotDePasseLigne(sheet, i + 1)) proteges++;
    } else {
      enAttente++;
    }
  }
  var message = "✅ " + proteges + " mot(s) de passe protégé(s). " + enAttente + " ligne(s) restent en clair car leur mail d'accès n'est pas encore parti : elles seront protégées automatiquement à l'envoi.";
  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (err) {
    Logger.log(message);
  }
}

/**
 * À exécuter UNE FOIS dans l'éditeur Apps Script : crée la colonne J « Projets enfants » et y recopie, pour les chefs de
 * projet qui n'ont encore rien, les projets de la colonne F. Les valeurs déjà remplies ne sont pas touchées.
 * Vérifiez ensuite la colonne J : c'est elle seule qui donne accès aux enfants (le Bureau y voit tous les projets).
 */
function initialiserProjetsEnfants() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  var data = sheet.getDataRange().getValues();
  sheet.getRange(1, 10).setValue('Projets enfants');
  var copies = 0;
  for (var i = 1; i < data.length; i++) {
    var role = data[i][4] ? data[i][4].toString() : '';
    var deja = data[i][9] === '' || data[i][9] === null || data[i][9] === undefined ? '' : String(data[i][9]);
    if (role === 'chef_projet' && deja === '' && data[i][5] !== '' && data[i][5] !== null) {
      sheet.getRange(i + 1, 10).setValue(String(data[i][5]));
      copies++;
    }
  }
  var message = "✅ Colonne J « Projets enfants » prête : " + copies + " chef(s) de projet renseigné(s). Vérifiez-la : elle seule donne accès aux enfants.";
  try {
    SpreadsheetApp.getUi().alert(message);
  } catch (err) {
    Logger.log(message);
  }
}

// ==========================================
// AUTORISATIONS ET DIAGNOSTIC DES PHOTOS
// ==========================================
// Après un redéploiement, Google peut retirer au script le droit de lire Drive sans rien redemander : les photos des
// nommés et des actualités deviennent illisibles. À lancer depuis l'éditeur, puis cocher « Tout sélectionner ».
function autoriserTout() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
}

// À lancer depuis l'éditeur : affiche pour chaque fiche de nommé si sa photo est lisible, sinon l'erreur de Drive.
function diagnostiquerPhotos() {
  var rows = readVoteRowsIfAny(VOTE_SHEETS.profiles);
  if (rows.length === 0) Logger.log('Aucune fiche de nommé.');
  for (var i = 0; i < rows.length; i++) {
    var label = normalizeMonthKey(rows[i].cells[0]) + ' ' + String(rows[i].cells[2] || rows[i].cells[1]);
    var id = String(rows[i].cells[5] || '');
    if (!id) { Logger.log(label + ' : pas de photo'); continue; }
    try {
      Logger.log(label + ' : ' + (DriveApp.getFileById(id).isTrashed() ? 'photo à la corbeille' : 'photo OK'));
    } catch (e) {
      Logger.log(label + ' : ERREUR ' + e.toString());
    }
  }
}

// À lancer depuis l'éditeur quand diagnostiquerPhotos dit « Élément introuvable » : compte utilisé, dossier des
// photos, et fichiers « nomme-… » retrouvés dans Drive (corbeille comprise).
function diagnostiquerDrive() {
  Logger.log('Compte qui exécute : ' + Session.getEffectiveUser().getEmail());
  var folderId = PropertiesService.getScriptProperties().getProperty('NOMINEE_PHOTO_FOLDER_ID');
  Logger.log('Dossier des photos (propriété) : ' + folderId);
  if (folderId) {
    try {
      var folder = DriveApp.getFolderById(folderId);
      Logger.log('Dossier : ' + folder.getName() + (folder.isTrashed() ? ' (À LA CORBEILLE)' : '') + ', propriétaire ' + (folder.getOwner() ? folder.getOwner().getEmail() : '?'));
      var inside = folder.getFiles();
      var n = 0;
      while (inside.hasNext() && n < 40) {
        var f = inside.next();
        Logger.log('  dans le dossier : ' + f.getName() + ' ' + f.getId() + (f.isTrashed() ? ' (corbeille)' : ''));
        n++;
      }
      if (n === 0) Logger.log('  le dossier est vide');
    } catch (e) {
      Logger.log('Dossier illisible : ' + e.toString());
    }
  }
  var found = DriveApp.searchFiles("title contains 'nomme-' and (trashed = true or trashed = false)");
  var count = 0;
  while (found.hasNext() && count < 40) {
    var g = found.next();
    Logger.log('Trouvé dans Drive : ' + g.getName() + ' ' + g.getId() + (g.isTrashed() ? ' (corbeille)' : ''));
    count++;
  }
  if (count === 0) Logger.log('Aucun fichier « nomme-… » visible par ce compte, ni dans la corbeille.');
}
