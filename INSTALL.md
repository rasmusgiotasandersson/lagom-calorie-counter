# Install Lagom Calorie Counter

**On Android you do not need this guide.** Download the app from the [latest release](https://github.com/rasmusgiotasandersson/lagom-calorie-counter/releases/latest) and paste your key in Settings; the steps are in the [README](README.md#get-it-running). This guide is for an iPhone, or if you want to build and run Lagom from its source code. **Stuck?** [Open an issue](https://github.com/rasmusgiotasandersson/lagom-calorie-counter/issues/new) or write to me on [LinkedIn](https://www.linkedin.com/in/rasmusanderssongbg/) and I will help.

There is no app-store release yet, so for now you run Lagom from its source code on your computer and open it on your phone through a free app called Expo Go. It takes about twenty minutes the first time. (If you would rather not do it yourself, open an AI agent such as Claude Code or Codex in the downloaded folder and ask it to follow this guide for you.)

## 1. Install Node.js and pnpm

1. Go to [nodejs.org](https://nodejs.org), download the version marked **LTS** and run the installer, accepting the defaults.
2. Open a terminal. On a Mac: press Cmd+Space, type *Terminal*, press Enter. On Windows: press the Windows key, type *PowerShell*, press Enter.
3. Run: 

```bash
npm install -g pnpm
```

## 2. Download Lagom

Open [github.com/rasmusgiotasandersson/lagom-calorie-counter](https://github.com/rasmusgiotasandersson/lagom-calorie-counter), choose the green **Code** button, then **Download ZIP**, and unzip it. You get a folder called `lagom-calorie-counter-main`.

## 3. Start it

In the terminal, type `cd ` (with a space after it), drag the `lagom-calorie-counter-main` folder into the window and press Enter. Then run:

```bash
pnpm install
pnpm --filter @scc/mobile start
```

The terminal shows a QR code.

## 4. Open it on your phone

*Android is the tested route. On an iPhone this goes through Expo Go too, but it has not been tried on one yet, and Expo Go supports only some phone features, so the camera or barcode scanner may not work.*

1. Install **Expo Go** from the App Store (iPhone) or Google Play (Android).
2. Make sure the phone is on the same Wi-Fi as the computer.
3. Android: open Expo Go and scan the QR code. iPhone: scan it with the Camera app and tap the link that appears.

## On an iPhone, without paying Apple

You do not need Apple's $99-a-year developer programme to run Lagom on your own iPhone. There are three ways, easiest first. None has been tried on an iPhone yet, so tell us where it goes wrong.

**A. Expo Go (no Mac needed).** The steps above already do this: install Expo Go, scan the QR code with the Camera app. It works only while the computer is running the app, and only if the Expo Go in the App Store supports the version of Expo that Lagom uses (check on the Expo Go page; if it does not, use B or C).

**B. Build it yourself with a free Apple ID (needs a Mac).**
1. Install Xcode from the Mac App Store, and open it once so it finishes installing its tools.
2. In Xcode, open Settings, then Accounts, and add your Apple ID. A free one is enough.
3. On the iPhone, turn on Developer Mode: Settings, Privacy & Security, Developer Mode. It restarts the phone.
4. Plug the iPhone into the Mac with a cable and tap Trust on both.
5. In the terminal, in the Lagom folder, run:

```bash
cd apps/mobile
npx expo run:ios --device
```

   If it asks you to choose a signing team, choose your own (Personal Team).
6. On the iPhone, open Settings, General, VPN & Device Management, tap your Apple ID and choose Trust.

The catch: with a free Apple ID the app stops opening after 7 days and has to be installed again by repeating step 5, and you can have only a few such apps at a time. Your data in the app stays between installs.

**C. Install a ready-made file with AltStore or Sideloadly (no building).** Tools such as [AltStore](https://altstore.io) and [Sideloadly](https://sideloadly.io) put an app file (an `.ipa`) on your iPhone, signed with your own free Apple ID, and AltStore refreshes it for you before the 7 days run out. This needs someone to build and publish the `.ipa` file first; when there is one, it will be on the project's [releases page](https://github.com/rasmusgiotasandersson/lagom-calorie-counter/releases), and these steps will say how to use it.

## 5. Add your key

Lagom estimates a meal by sending your photo or description to an AI model, using a key of your own. In the app, open **Settings** and paste the key. How to get one is below.

## Getting an OpenRouter key

The app uses AI models (to recognise what is on your plate and how much of it there is). It does not include one: you bring your own access, so you pay only for what you use and nobody sits between you and the model.

**What OpenRouter is.** [OpenRouter](https://openrouter.ai) is a service that gives access to many AI models, from Google, Anthropic, OpenAI and others, through one account and one key. Many apps that let you choose your own model use it. We have no connection to it: this project is not affiliated with, sponsored by or paid by OpenRouter. We suggest it because it is a standard tool for this and, as far as we know, usually the cheapest way to pay for exactly the AI you use, with no subscription. Check its current prices yourself at [openrouter.ai](https://openrouter.ai).

1. Go to [openrouter.ai](https://openrouter.ai) and choose **Sign in**. Create an account with your email, or with Google or GitHub.
2. Add credit: open your account menu, choose **Credits**, and add a small amount, such as $5. That lasts a long time (in the maker's tests a meal costs well under a cent). It is prepaid, so you cannot be charged more than you add.
3. Create the key: go to [openrouter.ai/keys](https://openrouter.ai/keys), choose **Create key**, give it a name such as "Lagom", and if you like set a credit limit on it. Copy the key when it is shown; it is shown only once. (Menu names may differ a little as the site changes.)
4. Paste it into the app: in Lagom open **Settings** and paste it into the API key field
5. Keep the key private, like a password. If it leaks, delete it on the same page and make a new one.

Your meals, weight and key stay on your phone. Photos are used for the estimate and are not kept.

## If something goes wrong

- *"command not found"*: close the terminal, open a new one, and try again.
- The phone cannot find the app: check that both are on the same Wi-Fi, and that a firewall is not blocking it.
- Estimates fail: check that the key is pasted without spaces and that your OpenRouter account has credit.

If you are stuck, [open an issue](https://github.com/rasmusgiotasandersson/lagom-calorie-counter/issues) and say which step.
