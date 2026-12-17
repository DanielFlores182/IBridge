### License

This project is proprietary and non-commercial. See the [LICENSE](LICENSE) file for full copyright ownership and commercial restriction terms.

# iBridge Tool

> **Congratulations!! You got a demo version of the iBridge tool — let's go through!!**  
> Want to donate to the project? Check our contacts and donation note at the end of this README.

---

## Installation Process

### macOS and Windows
You don't need anything extra; just keep clicking **"Next"** in the installer until you finish.

If you have problems opening the app or see a **"can't open an unverified app"** warning:
1. Right-click the app icon and select **Open**.
2. In the security prompt, click **Open anyway**.

### Debian / Ubuntu
```bash
sudo apt install ./IdiomsBridge_0.1.0_amd64.deb
```

### Other Linux Distributions (`.AppImage`)
You can get broad compatibility across Linux distributions using the **`.AppImage`** file. Simply make it executable / click on it to run on most distributions (note: there is no guarantee for niche, highly exclusive, or independent distributions, and file size/startup behavior can differ because it bundles dependencies).

**Tested Distributions:**
* Fedora
* Bazzite
* CachyOS
* Linux Mint

---

## How to Use?

We try to keep it simple: **Browse, Generate & Download!!**

```text
            _______                                  _______
           |      L\          _____________         |      L\           _____________
           |       |         /            /|        |       |          /            /|
           | .dbs  |  -->   /   iBridge  / |   -->  | .zip  |   -->   /            / |
           |_______|       /____________/  |        |_______|        /____________/  |
                           |            |  |         _______         |            |  |
                           |            |  /        |      L\        |    Java    |  /
                           |    Tool    | /    -->  |       |        |    IDE     | /
                           |____________|/          | .txt  |        |____________|/
                                                    |_______|
```

### 1st Step — LOAD
When you open the application, you will see a section for dragging and selecting files from your computer. Select a **`.dbs`** file for the project you wish to convert from **DbSchema** to a **Hibernate** project.

### 2nd Step — GENERATE
Click **GENERATE** and **iBridge** will read your file and create an `OUTPUT.TXT` file containing an explanation of your entire project in terms of **"IDIOMS"** to guide the semantics of your design—very useful for understanding the interactions between your entities.

Most importantly, you will see a screen generating your `.java` files, which you can then add to your Hibernate project.

### 3rd Step — DOWNLOAD
* Click **Download REPORT** to download your design description with idioms in a `.txt` file.
* **MAINLY!!** Click **Download Code** to get your `ibridge.zip`—the result of transforming your diagrams into Java code ready to integrate into your project.

Extract the file and place it in your project organized like this:

```text
YourProjectFile
        └──Source Packages
                 └──ibridge                     \
                       ├──entity1.java          |
                       ├──entity1PK.java        |
                       ├──entity2.java          |   Your Generated folder
                       ├──entity3.java          |
                       ...                      |
                       ├──entityN.java          /
                 └──main
                       └──main.java
        └──Project File
                └──persistence.xml
        └──Other Sources
                └──pom.xml
```

Make sure you set up your `persistence.xml` properly with your Java files and run your persistence logic in `main.java` (Hibernate stuff you already know :) ).

---

## What is Idioms and Why?

Experienced database designers often encounter certain design patterns throughout their work; they develop a critical eye that allows them to reuse these patterns or anticipate their application in new designs.

**"Idioms"** introduces concepts for describing the patterns that emerge within the world of **E-R (Entity-Relationship)** modeling.

There are **7** such idioms—to be precise—which can describe any possible interaction within any design, whether already created or yet to be developed.

Backing your project with a tool based on these idioms can enhance the semantic robustness of your design and ensure it adheres to best practices.

Unsure how to design using idioms? No problem—most people don’t start out knowing them. If your design is sound, you will inevitably find these idioms present in your work. Over time, you will discover that thinking in terms of idioms is a great way to sharpen your analytical skills.

And when you review your `output.txt` file—which is written in a high-level idioms language—you will find your diagram significantly enriched from a conceptual standpoint.

If you are skeptical about the sufficiency of just 7 idioms and believe you have discovered a new one, get in touch! We love talking about idioms!

### Wanna learn more about idioms?
You can read more and gain a more professional understanding of what "idioms" are by checking out the articles by their discoverer, **Marcelo Flores**:

* [ER Idioms — Marcelo Flores](https://marcelofloress.wordpress.com/er-idioms/)

---

## Contact Us!!

**Project Developer**
* Daniel Flores — `corpsoda@gmail.com`

**Project Reviewer**
* `marceloflores.s@fcyt.umss.edu.bo`
* `marcelo.trancos@gmail.com`

**Developers from other projects within the joint team:**
* Kevin Huayllas
* Jhoel Mamani — `adamjhoelmc@gmail.com`

---

> **Don't forget to donate so that we can continue our research!!!**
>
> account direction:  13RRaawcrNSgFKVcDBytpYdmB9i8b5Pw8s

<img width="240" alt="WhatsApp Image 2026-12-16 at 8 29 29 PM" src="https://github.com/user-attachments/assets/d72ea932-6cd6-4389-b87a-c925e55cb450" />
