/**
 * ZipBi Media Archival Web App - Google Apps Script
 * Automatically archives original business cover photos and PDF menus to Google Drive.
 * 
 * Setup Instructions:
 * 1. Open https://script.google.com and create a new project named "ZipBi Media Archival".
 * 2. Paste this entire file into Code.gs.
 * 3. Go to Project Settings -> Script Properties, and add:
 *    Key: ARCHIVAL_SECRET
 *    Value: your-secure-secret-token (matches VITE_ARCHIVAL_SECRET in ZipBi)
 * 4. Click Deploy -> New deployment -> Select type: Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the Web app URL and paste into your ZipBi .env as VITE_GOOGLE_APPS_SCRIPT_ARCHIVE_URL.
 */

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ success: false, error: "Empty request payload" });
    }

    var data = JSON.parse(e.postData.contents);

    // 1. Authenticate Request
    var scriptProps = PropertiesService.getScriptProperties();
    var configuredSecret = scriptProps.getProperty("ARCHIVAL_SECRET") || "zipbi-archival-secure-token";

    if (!data.secret || data.secret !== configuredSecret) {
      return jsonResponse({ success: false, error: "Unauthorized: Invalid archival secret token" });
    }

    if (!data.businessId || !data.businessName || !data.coverImageUrl) {
      return jsonResponse({ success: false, error: "Missing required fields (businessId, businessName, coverImageUrl)" });
    }

    // 2. Locate or Create Root & Business Folders
    // Hierarchy: ZipBi / Archived Businesses / {locality} / {businessName}
    var rootFolder = getOrCreateFolder(DriveApp.getRootFolder(), "ZipBi");
    var archiveRoot = getOrCreateFolder(rootFolder, "Archived Businesses");
    var localityName = (data.locality || "Coimbatore").trim();
    var localityFolder = getOrCreateFolder(archiveRoot, localityName);

    var safeBizName = data.businessName.replace(/[/\\?%*:|"<>]/g, "-").trim();
    var bizFolder = getOrCreateFolder(localityFolder, safeBizName);
    bizFolder.setDescription("ZipBi Business ID: " + data.businessId);

    // 3. Fetch and Save Cover Photo
    var coverResp = UrlFetchApp.fetch(data.coverImageUrl);
    var coverBlob = coverResp.getBlob();
    var coverExt = data.coverImageExt || "jpg";
    coverBlob.setName("cover-original." + coverExt);

    // Overwrite existing file if already archived
    var existingCovers = bizFolder.getFilesByName("cover-original." + coverExt);
    while (existingCovers.hasNext()) {
      existingCovers.next().setTrashed(true);
    }
    var coverFile = bizFolder.createFile(coverBlob);
    coverFile.setDescription("Original cover photo for " + data.businessName + " (ID: " + data.businessId + ")");

    // 4. Fetch and Save PDF Menu (if present)
    var menuFileId = null;
    if (data.menuPdfUrl) {
      try {
        var menuResp = UrlFetchApp.fetch(data.menuPdfUrl);
        var menuBlob = menuResp.getBlob();
        menuBlob.setName("menu-original.pdf");

        var existingMenus = bizFolder.getFilesByName("menu-original.pdf");
        while (existingMenus.hasNext()) {
          existingMenus.next().setTrashed(true);
        }
        var menuFile = bizFolder.createFile(menuBlob);
        menuFile.setDescription("Original PDF menu card for " + data.businessName + " (ID: " + data.businessId + ")");
        menuFileId = menuFile.getId();
      } catch (menuErr) {
        Logger.log("Menu download warning: " + menuErr.toString());
      }
    }

    return jsonResponse({
      success: true,
      folderId: bizFolder.getId(),
      folderUrl: bizFolder.getUrl(),
      coverFileId: coverFile.getId(),
      menuFileId: menuFileId
    });

  } catch (err) {
    Logger.log("Archival error: " + err.toString());
    return jsonResponse({
      success: false,
      error: err.toString()
    });
  }
}

/**
 * Finds an existing folder by name inside parent, or creates it if not found.
 */
function getOrCreateFolder(parentFolder, folderName) {
  var folders = parentFolder.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next();
  }
  return parentFolder.createFolder(folderName);
}

/**
 * Formats JSON response for Web App
 */
function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
