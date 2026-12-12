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
    public partial class ValidateForm : Form
    {
        private string mInputText;
        public string InputText
        {
            get { return mInputText; }
        }
        private Image mBitmap;

        private string imgUrl;
        public ValidateForm(byte[] img)
        {

            if (img != null)
            {
                MemoryStream ms = new MemoryStream(img);
                mBitmap = Image.FromStream(ms);
            }
            InitializeComponent();
        }

        private void button1_Click(object sender, EventArgs e)
        {
            mInputText = textBox1.Text.Trim();
            this.DialogResult = System.Windows.Forms.DialogResult.OK;
        }

        private void ValidateForm_Load(object sender, EventArgs e)
        {

            mInputText = "";

            /* if (!string.IsNullOrEmpty(this.imgUrl))
             {
                  pictureBox1.ImageLocation = this.imgUrl;
             }*/

            if (mBitmap != null)
            {
                pictureBox1.Image = mBitmap;
            }

        }
    }
}
