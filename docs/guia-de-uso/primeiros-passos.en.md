# Getting Started

**Servus** is designed so any volunteer can start using it in seconds, without creating an email login or memorizing passwords.

<div class="svs-video-card svs-video-card--single">
  <div class="svs-video-player">
    <video controls preload="metadata" playsinline poster="../../../assets/images/preview-schedules.png">
      <source src="../../../assets/videos/Servus%20-%20Tutorial%20do%20app.mp4" type="video/mp4">
      Your browser does not support HTML5 video playback.
    </video>
  </div>
  <div class="svs-video-body">
    <div class="svs-video-meta">
      <span class="svs-video-tag">Video tutorial · Onboarding &amp; daily use (PT-BR audio)</span>
    </div>
    <h3>Get to know the Servus app</h3>
    <p>
      See in practice how to sign in with your credential, track schedules, confirm attendance, request swaps, and configure your availability.
    </p>
  </div>
</div>

---

## How passwordless login works

Instead of an email and password, each person registered in the church receives a unique **credential code** in the format `SVS-XXXXXXXXXX` (generated with unambiguous characters, excluding `0`, `O`, `1`, `I`, and `L`).

![Servus login screen with credential code and QR Code](../assets/images/preview-login.png)

### Credential lifecycle

| Status | Meaning |
| :----- | :------ |
| **First access (`PENDING`)** | Leadership registered the participant and generated a temporary code for first login. |
| **Active (`ACTIVE`)** | The participant completed first access, chose a handle (`@username`), and holds their permanent code. |
| **Recovering (`RECOVERING`)** | Leadership issued a temporary recovery code for someone who lost their previous code. |
| **Inactive (`INACTIVE`)** | Access suspended by leadership; login is blocked until reactivated. |

---

## Step-by-step first access

1. **Receive an invite from leadership:** your department manager (or administrator) registers your name and gives you a temporary first-access code.
2. **Open the Servus URL** in your phone or desktop browser and enter the code *(for future desktop logins after activation, you can also sign in by scanning a QR Code with your primary phone)*.
3. **Complete your initial profile:**
   - Review or adjust your **first and last name**;
   - Choose a unique **handle (`@username`)** (3 to 15 characters: lowercase letters, numbers, `_`, or `.`);
   - Enter your **phone number** (editable later in **My Profile**; Administrators and Developers do not provide a phone number);
   - Set your initial availability and preferred Sunday service (you can update this anytime).
4. **Save your permanent code:** upon finishing onboarding, Servus generates your **personal permanent code**. Store it safely (such as in a password manager or secure note).

!!! info "Phone privacy and usage"
    Your phone number is used solely for platform features—such as upcoming WhatsApp notifications—and is **visible exclusively to you** (nobody else in the church can see your number in the app).

!!! warning "Protect your permanent code"
    The permanent code replaces the temporary first-access code. After activation, only you can view it—leadership cannot retrieve it.

---

## Lost my code: how to recover access

1. Ask your **Department Manager**, **General Manager**, or **Administrator** to generate a new access code on the **Participants** screen.
2. Your account enters **Recovering** state and leadership hands you the generated temporary code.
3. Sign in to Servus with that temporary code, finish recovery, and save the new permanent code generated for you.

!!! tip "Sessions, device limit & QR Code login"
    Your session stays signed in for up to **30 days** per device (with automatic renewal), and each regular account can keep up to **4 devices** connected simultaneously. On your **primary phone**, tap your avatar and open **My Devices** to rename or disconnect devices and link computers via **QR Code** ([see Devices & QR Code Access](dispositivos-e-acesso.md)).

---

## Installing Servus on your phone (PWA)

Servus is a **Progressive Web App (PWA)**: no app store required, minimal storage footprint, and native device notifications.

=== "Android (Chrome / Edge)"

    1. Open Servus in Chrome or Edge.
    2. Tap the **Install app** banner—or open the browser menu (`⋮`) in the top right.
    3. Tap **Add to Home screen** / **Install app** and confirm.

=== "iPhone / iPad (Safari)"

    1. Open Servus in **Safari** (other iOS browsers do not support PWA push notifications).
    2. Tap the **Share** button (square with upward arrow) at the bottom bar.
    3. Scroll and tap **Add to Home Screen**.
    4. Confirm by tapping **Add**.

    !!! info "Notifications on iOS"
        On iPhone/iPad (iOS 16.4+), push notifications only become available when you launch Servus **from the installed Home Screen icon**.

=== "Desktop (Chrome / Edge)"

    1. Open Servus in Chrome or Edge.
    2. Click the install icon in the right side of the address bar.
    3. Click **Install** to run Servus as a standalone desktop window.

---

## Recommended initial setup

Once you sign in for the first time, review three quick settings:

1. **Light or dark theme:** toggle from the sidebar menu according to your preference.
2. **My availability:** mark the shifts you can serve and pick the Sunday service you attend ([see Availability & Absences](disponibilidade-e-ausencias.md)).
3. **Device notifications:** enable Web Push in **My Profile** to receive new schedule alerts, 24h reminders, and swap requests ([see Notifications](notificacoes-e-integracoes.md)).
