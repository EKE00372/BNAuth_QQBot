using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Data;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace SmartQQTest
{
    public partial class QRCodeForm : Form
    {


        public QRCodeForm()
        {
            InitializeComponent();
        }


        public void ShowQrCode(byte[] img)
        {

            if (img != null)
            {
                MemoryStream ms = new MemoryStream(img);
                Image mBitmap = Image.FromStream(ms);

                if (mBitmap != null)
                {
                    pictureBox1.Image = mBitmap;
                }

                this.TopMost = true;


                this.Show();


            }



        }


    }
}
