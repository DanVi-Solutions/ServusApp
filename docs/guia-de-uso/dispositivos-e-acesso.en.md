# Devices & QR Code Access

Servus organizes your connected devices to protect your credential, make desktop sign-in effortless without typing your code, and prevent forgotten sessions on old hardware.

---

## Connected device limit

Every standard account can stay signed in on up to **4 devices at the same time** (phones, tablets, or computers), with **30-day** sessions automatically renewed during active use.

- If you try signing in on a **5th device**, login is blocked (`DEVICE_LIMIT`) until you disconnect one of your existing devices from your primary phone.
- **Exception:** accounts with the **Administrator** or **Developer** role have **no device limit**.

---

## What is the Primary Phone

To protect account security, managing connected devices is centralized on a single **primary phone**:

- **Only phones can be primary:** desktop computers and laptops can never manage devices.
- **Default assignment:** until you pick another phone, your primary device is the **first phone** you signed in on (the oldest active mobile session).
- **Actions exclusive to the primary phone:**
  - opening **My Devices** and viewing all connected sessions;
  - approving desktop **QR Code** logins;
  - **renaming** any connected device;
  - **disconnecting** other devices remotely;
  - **transferring** the primary phone role to another connected phone.
- **If the primary phone signs out:** if you log out on the primary phone (or disconnect it), the next longest-connected phone automatically becomes primary.

!!! info "Special rule for Administrators and Developers"
    `ADMINISTRATOR` and `DEVELOPER` accounts **do not have a single primary phone**: **any phone** connected to those accounts can open **My Devices**, disconnect devices, rename devices, and approve QR Code logins. Desktop computers remain blocked from device management.

---

## How to set or switch your primary phone

### 1. When signing in on a new phone

Whenever you log in on a **new phone** (different from your current primary phone), during the **first 10 minutes** of the session Servus automatically prompts **"New phone detected"**:

- Tap **Make primary** to transfer device management immediately.
- If you choose **Not now**, the previous phone remains primary. After the 10-minute window expires, only the current primary phone can transfer the role (or you can sign out and back in on the new phone).

### 2. From your current primary phone

1. On the primary phone, tap your avatar and open **My Devices**.
2. Tap another connected phone in the list.
3. Choose **Make primary** and confirm.

### 3. If you switched phones or lost the old one

- **Still have your credential code:** sign in on the new phone (if already signed in there, sign out and log back in) to receive the **10-minute prompt** and claim the primary role.
- **Reached the 4-device limit:** ask your **Department Manager**, **General Manager**, or **Administrator** to clear your sessions in **Participants**, then sign in on your new phone.

---

## My Devices screen

On mobile, tap your avatar in the top corner and select **My Devices** (`/devices`):

- **Mobile-only shortcut:** on desktop, the menu item is hidden (and direct navigation shows a message directing you to your primary phone).
- **Connection summary:** displays how many of the **4** allowed slots are in use (or total connected devices for Admins/Developers).
- **Device list:** highlights the current device, shows when each device connected, and displays its **last active** timestamp.
- **Rename device:** tap a device and click the edit icon to assign a friendly name (up to **40 characters**, e.g., *"Ana's Phone"* or *"Church Laptop"*). Clearing the field restores the automatic browser/OS name.
- **Disconnect device:** ends that device's session **immediately**—active tokens stop working right away and require signing in again. *(To sign out of the phone currently in your hand, use **Sign out** in your avatar menu.)*

---

## Signing in on desktop with QR Code

On desktop computers and laptops, you don't need to type your credential code—just approve the login using your primary phone:

![Sign in with QR Code option on the Servus login screen](../assets/images/preview-login.png)

```mermaid
sequenceDiagram
    actor U as User on desktop
    participant WEB as Login Screen (Desktop)
    participant API as Servus API
    actor CEL as Primary Phone

    U->>WEB: Clicks "Sign in with QR Code"
    WEB->>API: POST /auth/qr-login
    API-->>WEB: Displays QR Code (valid for 2 min)
    loop Every 2 seconds
        WEB->>API: POST /auth/qr-login/status
    end
    U->>CEL: Opens My Devices → Scan QR Code
    CEL->>API: POST /auth/qr-login/preview
    API-->>CEL: Shows requesting browser/OS
    U->>CEL: Confirms by tapping "Connect"
    CEL->>API: POST /auth/qr-login/approve
    API-->>WEB: Next poll returns APPROVED + session
    WEB-->>U: Automatically signed in
```

### Step by step

1. On your **desktop**, open the Servus login page and click **Sign in with QR Code** (only visible on desktop).
2. A single-use QR Code valid for **2 minutes** appears (if it expires, click **Generate another**).
3. On your **primary phone**, tap your avatar, open **My Devices**, and tap **Scan QR Code** / **Connect device**.
4. Grant camera permission (if prompted) and point the camera at the desktop screen.
5. Your phone displays the requesting browser and OS so you can verify it's you—tap **Connect**.
6. Moments later, the desktop screen logs into your account automatically.

!!! info "Camera & QR Code login privacy"
    - QR scanning happens **strictly locally in your phone's browser**: Servus receives only the decoded string and **never records or uploads images or video**.
    - QR login requests store only the requesting browser's User-Agent for at most **2 minutes**, and are deleted as soon as login completes or expires.
