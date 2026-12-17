Congratulations !! you get a demo version of the iBridge tool lets go through!!

**want to donate the project? read our contacts at the end of the readme
============================================================================================================
                                            installation process
============================================================================================================

*MacOs and Windows
    You don't need anything extra;
    just keep clicking "next" in the installer, until you finish.
    if you have problens to open the app or have a "cant open an unverified app"
    just right click the icon and select open, now the "cant open an unverified app"
    advise will have a "open any way" button

*Debian
    Use sudo apt Install ./IdiomsBridge_0.1.0_amd64.deb

*Do you have other Linux Distro?
 You can have universal compatibility with Linux with de .AppImage file
 Simply click on it, and it will run on most Linux distributions;
 however, there is no guarantee for niche, highly exclusive, or independent distributions.

 (The file size and performance differ with AppImage, as it includes all the libraries and
 dependencies necessary to run on any operating system.)

 **Distros Tested**
    Fedora
    Bazzite
    CachyOs
    LinuxMint

============================================================================================================
                                            How to use?
============================================================================================================
                        We try to keep it simple Browse,Generate & Download!!
            _______                                  _______
           |      L\          _____________         |      L\           _____________
           |       |         /            /|        |       |          /            /|
           | .dbs  |  -->   /   iBidge   / |   -->  | .zip  |   -->   /            / |
           |_______|       /____________/  |        |_______|        /____________/  |
                           |            |  |         _______         |            |  |
                           |            |  /        |      L\        |    Java    |  /
                           |    Tool    | /    -->  |       |        |    IDE     | /
                           |____________|/          | .txt  |        |____________|/
                                                    |_______|

*1rst Step LOAD

    When you open the application, you will see a section for dragging and selecting files from your computer.
    Select a .dbs file for the project you wish to convert from dbschema to a Hibernate project.

*2nd Step Generate

    CLICK GENERATE and iBridge will read your file and create an OUTPUT.TXT file containing an explanation
                    of your entire project in terms of "IDIOMS" to guide the semantics of your design
                    very useful for understanding the interactions between your entities.

    Most importantly!!!, you will see a screen generating your .java files, which you can then add to your Hibernate project.

*3th Step Download

    you can click dowload REPORT to download your design description with idioms in a txt file.

    MAINLY!!! click download Code to get your ibridge.zip!!!
    This is the result of transforming your diagrams into Java code that is ready to run!!!

    Extract the file and place it in your project so that it is organized like this:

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

 make sure you setup right your persistence.xml with your java files
 and Run your persistnece in your main.java (hibernate stuff your already now :) )

============================================================================================================
                                           What is Idioms and Why?
============================================================================================================

    Experienced database designers often encounter certain design patterns throughout their work;
    they develop a critical eye that allows them to reuse these patterns or anticipate their
    application in new designs.

    "Idioms" introduces concepts for describing the patterns that emerge
    within the world of E-R (Entity-Relationship) modeling.

    There are 7 such idioms—to be precise—which can describe any possible interaction within any design,
    whether already created or yet to be developed.

    Backing your project with a tool based on these idioms can enhance the semantic
    robustness of your design and ensure it adheres to best practices.

    Unsure how to design using idioms? No problem—most people don’t start out knowing them.
    If your design is sound, you will inevitably find these idioms present in your work.

    Over time, you will discover that thinking in terms of idioms is a great way to sharpen your analytical skills.

    And when you review your `output.txt` file which is written in a high-level idioms language you will find your diagram
    significantly enriched from a conceptual standpoint.

    If you are skeptical about the sufficiency of just 7 idioms and believe you have discovered a new one,
    get in touch! We love talking about idioms!

*wanna lear more about idioms?
    You can read more and gain a more professional understanding of what "idioms" are
    by checking out the three articles by their discoverer, Marcelo Flores.

    https://marcelofloress.wordpress.com/er-idioms/

============================================================================================================
                                          Contact us!!
============================================================================================================
Project developer

Daniel Flores
corpsoda@gmail.com

Project reviewer

marceloflores.s@fcyt.umss.edu.bo
marcelo.trancos@gmail.com

developers from other projects within the joint team:

Kevin Huayllas
&
Jhoel Mamani
adamjhoelmc@gmail.com
============================================================================================================
                           Don't forget to donate so that we can continue our research!!!
============================================================================================================

<img width="1029" height="1599" alt="WhatsApp Image 2026-12-16 at 8 29 29 PM" src="https://github.com/user-attachments/assets/d72ea932-6cd6-4389-b87a-c925e55cb450" />
